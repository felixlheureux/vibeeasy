# Task 310 — App-Owned Authentication Working/Live Acceptance

**Type:** Integrated acceptance; only a bounded adaptation of the existing auth harness is included. Product/runtime defects route to the smallest owning follow-up.
**Status:** Queued — Tasks 347–350 completed under [346 — App-owned authentication simplification](346-app-owned-authentication-simplification-plan.md). The former dashboard-managed account acceptance is superseded by explicit human direction on 2026-10-08, not declared passed.
**Priority:** P0
**Parent:** [278 — App Authentication Beta Plan](278-app-authentication-recipe.md); [346](346-app-owned-authentication-simplification-plan.md) owns the superseding scope and prerequisite sequence.
**Depends on:** completed ordinary auth/runtime foundations, then [347](347-app-owned-better-auth-source.md) → [348](348-retire-dashboard-app-account-management.md) → [349](349-retire-platform-app-account-provisioning.md) → [350](350-publish-app-owned-authentication-source.md).
**Successor:** [311 — Database capability recipe standard](311-database-capability-recipe-standard.md), then the existing recipe/starter queue subject to its independent decisions.

## Scope change and preserved history

The prior specification and complete execution record are preserved **byte-for-byte** in [managed-authentication acceptance history](app-authentication-managed-acceptance-history.md). That file is historical evidence, not an executable queue entry. Its later supersession statements describe earlier decisions and do not override Task 346. Completed Tasks 303–306/309/314–318 remain unchanged.

Do not start another old dashboard create/reset acceptance loop. Safely settle or inspect already-admitted work and clean only receipt-owned resources. Existing failures, passed sub-journeys, publication identities and known fixes remain useful evidence; none is relabelled as passing the new full acceptance.

The new target is an ordinary editable Better Auth application. New baseline users register and sign in **inside the App**; first registration grants no privileged role. The VibeEasy dashboard and Platform no longer administer App users. This changes registration policy only for the new immutable starter version; existing Project source, data and policy must not change implicitly.

## Task-size gate and authoritative path

This is final validation, not another auth/platform implementation epic. Use no more than three coherent milestones below. Adapting the existing harness from dashboard enrollment to ordinary App signup is included; a new test framework, provider recovery mechanism, auth protocol or broad runtime repair is not.

Read `AGENTS.md`, `docs/debugging.md`, `docs/testing.md`, `docs/app-standard.md`, Task 346 and its completed child evidence. Inspect the actual current owners:

```text
tests/cloud/app-authentication.cloud.test.ts
tests/cloud/release-acceptance.ts
tests/cloud/fixtures.ts; oauth.ts; browser.ts; mcp.ts
vitest.cloud.config.ts; scripts/cloud-test.ts; package.json
templates/app/tests/worker/auth.runtime.test.ts
templates/app/tests/worker/notes.runtime.test.ts
tests/app-live-d1.ts
```

Use the current shipped artifact/candidate and runtime paths, not a copied authoring file that the actual Project never loaded. VibeEasy human login/MCP authorization remains real where fixture setup requires it; App signup/login is a different identity and request path.

## Engineering-quality preflight

**Authority and reuse:** ordinary App Hono/Better Auth handlers and real D1 own users/sessions. Existing cloud world, selected template, source checkpoint, deployment service and exact receipt cleanup own resources. Reuse these helpers rather than introducing an App-user seed service or another private account API.

**State/races:** ordinary same-email uniqueness and independent users remain library/DB behavior. Remove tests exclusive to the deleted singleton first-user/reset protocol with that feature; do not replace them with an exactly-one-first-visitor rule. Preserve unknown-effect inspection for real checkpoint, recovery and deployment operations. A lost response is not permission for automatic mutation replay.

**Trust:** preserve private Working access, normal App cookie namespace, exact trusted origin/CSRF, protected Notes ownership, secret isolation and no password in MCP/LLM/Platform DTOs/logs. Synthetic test credentials are ephemeral within the fixture/browser and never printed or committed. Real VibeEasy human Account/Security remains outside the removed App administration feature.

**Pinned guarantees:** inspect current Better Auth APIs and rate-limit headers against the installed versions. An observed, definitively rejected 429 can follow the existing bounded provider-declared backoff semantics; timeouts/unknown outcomes cannot be replayed as equivalent. Do not disable rate limiting to make a rapid acceptance sequence pass.

**Configuration/bounds:** no test/runtime timeout increase, CPU change, cached cloud success, broad parallelism, arbitrary sleep or reduced cold/recovery repetition. Use the current authorized test target and explicit destructive-test preflight. Local observation must not be reported as hosted proof.

## Retained and retired proof map

| Prior obligation | New owner/disposition |
| --- | --- |
| Working login, cookie/origin security, protected data and logout | Retained through actual App signup/signin/session endpoints and browser |
| Dashboard password generation/copy/reset/status and signed first-user races | Removed with that feature; retain negative proof that retired BFF/Platform/new-App routes cannot mutate or disclose users |
| Working/Live user and secret separation | Retained with ordinary independently registered App users |
| Populated authentication D1 recovery and Notes persistence | Retained with normal Better Auth tables/FKs and actual physical replacement |
| First and subsequent Live release continuity | Retained; no dashboard credential ceremony |
| Source-controlled signup policy | New default is enabled; a disposable false-policy source fixture still proves direct API enforcement |
| No credential leakage, browser usability and exact owned cleanup | Retained; traces/screenshots must not contain credential values |

Record exact old test/variant → retained, removed-with-feature or migrated proof before editing. Keep existing coverage thresholds/exclusions. A smaller product legitimately has fewer custom-protocol tests; never claim numerically unchanged coverage merely because the removed code is no longer counted. Preserve all relevant negative/race/persistence/platform trust cases in their actual owning suites.

## Milestone 1 — Adapt and isolate the login reproduction

Confirm Task 350's replacement App v1 source hash, deployed revisions, migrations, ordinary auth-root/bindings and reconciled pending operations. Task 350's [completion evidence](350-publish-app-owned-authentication-source.md#completion-evidence) records App version `1`/UUID `01995b6f-0000-7000-8000-000000000004`, source `app/1/sha256:505a4a872c162e4e28ab4771f5ce3e8806d6fcf3dbf6d11adc4d16ea5c9e0df0`, initial Git SHA `26409f92603be24c6c8ec13f08a90a7d60d3448e`, 21 migrated catalog steps, exact accepted development Worker/image versions and confirmed old-Project cleanup. Do not reuse old managed-enrollment Projects or credentials; adapt the historical harness first and create fresh receipt-owned Projects. Missing or mixed prerequisites block this acceptance; do not deploy/reset silently from this test.

Adapt the existing cloud file/helpers to use real App `/signup` and `/login`. Remove dashboard App-user readiness/password/reset steps and their now-unused helper state. Retain human VibeEasy fixture login and Project authorization. No direct D1 user insertion, forged session, simulated hosted response or signup bypass.

Provide an independently selectable login-sized scenario or use an existing genuinely independent one. It must own its prerequisites and cleanup and prove ordinary registration/signin/protected access. A filename/title filter cannot select an inner phase of a large `it`; do not pretend it can. Keep the complete persistence/release journey separate and reachable from the unfiltered auth file. Do not add a hidden flag reducing the maintained full journey.

**Validate:** local auth/client tests and tooling/static checks for the changed harness. During investigation inspect the first failing request, not the last DOM timeout. Do not execute the full repository/cloud gates after each helper edit.

## Milestone 2 — Working authentication and recovery

On a new disposable Project whose exact selected source matches the simplified artifact:

1. Verify unauthenticated protected data is rejected, `/health` is public within the intended ingress, and the App exposes the ordinary signup link/API. Private Working ingress still requires its existing Project capability.
2. Register a normal user through the actual App UI. Verify no privileged first-user role/Project-owner association and no falsely verified email. Sign out and sign in through normal Better Auth endpoints. Assert real cookie attributes/namespace, session resolution and protected data access.
3. Register a second user in an independent clean browser context. Verify both users' Notes and writes remain isolated and ownership is server-derived. Copy only the legitimate preview capability if the existing fixture requires it; never copy another App session or VibeEasy human cookie into the App.
4. Preserve wrong-origin/CSRF, malformed/duplicate input, rate-limit and safe-error evidence at the lowest-cost real boundary. Reuse same-effective-input local Worker evidence for exhaustive variants; retain representative hosted origin/cookie/ownership checks that validate ingress. Do not add a full cloud run per negative case.
5. Checkpoint the populated normal auth/Notes data, physically replace the owned Sandbox, and prove exact source/database recovery. Preserve user identity/Notes; session continuity is asserted only where actual Better Auth lifetime permits, otherwise ordinary re-login must work. Retain schema/index/FK/trigger portability regressions in the D1 owner rather than relying on this full browser journey alone.

**Validate:** every assertion uses actual target responses/state. A startup failure is a startup problem; do not patch auth to compensate. Keep unknown operation handling and diagnostics-before-cleanup. Changing the product's debugging instrumentation is a separate scoped defect fix, not permission to extend this acceptance epic.

## Milestone 3 — Live separation, continuity and retirement proof

Release the exact supported checkpoint through the existing authorized test/development path. Verify ready candidate, actual public health, runtime auth secret marked secret without exposing its value, correct origin and independent Live D1. Working rows/users must not appear in Live.

Register an independent ordinary Live user in the App; use distinct fixture credentials so Working and Live cannot be confused. Verify login/logout, protected Notes, host/origin isolation and no VibeEasy control credentials reaching generated code. Then release a code-only change with compatible auth schema and verify the same Live database/user/owned data and stable session-secret behavior. No automatic import from Working or secret rotation.

On disposable Working source only, set the existing signup policy false and prove the UI/direct signup API close while existing users can still sign in. Restore/discard that fixture without changing retained defaults or a real customer's policy. Do not ship unconfigured forgot-password/email/social/admin controls merely to satisfy an old checklist.

Probe the retired dashboard BFF/Platform App-user routes and new App internal account route using the correct deployed target: canonical non-success, no forwarding/mutation and no credential reflection. Keep human Account/Security/Database Settings working. Correlate local absence proof from 348/349 with actual deployed removal, not only a hidden UI.

Run the required full deterministic gate for the final effective candidate and the **complete revised auth cloud file**, with no title filter, no removed persistence/release stages and exact owned cleanup. The whole unrelated cloud suite remains governed by its existing release/performance acceptance owner; this task does not require repeating every cloud file after a login edit.

## Debugging, failures and cleanup

Follow `docs/debugging.md`: hypothesis → smallest sufficient experiment → focused regression → credible final candidate → required full proof. After two expensive same-boundary attempts without new evidence, improve observation before another run. Do not confuse a 429 rejection, DNS failure, cookie/ingress issue, wrong artifact or D1 import failure with a generic login failure.

Preserve first-failure and partial-success evidence with exact harness/deployed identities. Do not retain screenshots/HAR/traces containing credentials in the repository. Remove temporary logs, source patches, fake responses and debug overrides before final validation. Verify cleanup of precisely owned browser/process/provider/SQL resources, including uncertain existing deployments before deleting their owner. An unresolved cleanup or unexecuted hosted gate is not a pass.

## Verification ladder

Read actual scripts and supported selectors. During debugging use the affected file/title, not this entire list. Completion starting points:

```bash
corepack pnpm --filter vibeeasy-app exec vitest run --project worker tests/worker/auth.runtime.test.ts tests/worker/notes.runtime.test.ts
corepack pnpm typecheck:tooling
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
# Explicit approved cloud target/preflight; entire revised file, not a reduced smoke:
corepack pnpm test:cloud tests/cloud/app-authentication.cloud.test.ts
```

Use the implemented force-fresh mechanism if local caching has since shipped. Preserve the original full gate and explicit external lanes for retained behavior; do not add unsupported flags or a new runner. A docs-only task-authoring change does not execute any of these commands or cloud operations.

## Acceptance criteria

- [ ] exact new immutable App source reaches genuine Working readiness and ordinary signup/signin/session/logout without privileged first-user behavior;
- [ ] real browser cookie/origin/CSRF and server-owned two-user data isolation are retained;
- [ ] populated normal authentication data and Notes survive actual source/D1 recovery;
- [ ] independent Live signup/login and subsequent compatible release preserve the correct Live database, user/data and auth-secret semantics;
- [ ] source-closed signup remains enforced, and retired App-administration paths are absent without breaking VibeEasy human security;
- [ ] retained/retired proof map, fresh final gates, revision identity and privacy/cleanup evidence are complete;
- [ ] no root rotation, old-Project policy/data rewrite, timeout shortcut, new security platform or hidden debug residue was introduced.

## Historical execution evidence — not the current target

The complete prior file is retained as [managed-authentication acceptance history](app-authentication-managed-acceptance-history.md). Its content blob is unchanged from `81fb8dac77e4a8c158c74d9ca15acf67b7589483` (`ba904be593dbfa33c7a33ea6486175e6f74b4fc7`). Retain the actual implementation fixes and truthful passed/failed/unreached distinctions described there.

### Execution evidence — 2026-10-07

See the [unchanged original execution record](app-authentication-managed-acceptance-history.md#execution-evidence--2026-10-07), including initial configuration, startup failures, deployment identities and cleanup. It does not certify the new App-owned scope.

### Cookie namespace correction and further acceptance — 2026-10-07

See the [preserved cookie correction record](app-authentication-managed-acceptance-history.md#cookie-namespace-correction-and-further-acceptance--2026-10-07). Keep `vibeeasy-app` and platform cookie filtering.

### Resumed inspection — 2026-10-08

See [resumed inspection](app-authentication-managed-acceptance-history.md#resumed-inspection--2026-10-08); preserve real configuration/deployment/DNS evidence rather than rewriting its outcome.

### Network recovery and hosted regression — 2026-10-08

See [recovery and regression evidence](app-authentication-managed-acceptance-history.md#network-recovery-and-hosted-regression--2026-10-08); retain D1 export/import, candidate-inspection and controlled cleanup corrections.

### Live selection correction and obsolete field removal — 2026-10-08

See [the original Live-selection correction](app-authentication-managed-acceptance-history.md#live-selection-correction-and-obsolete-field-removal--2026-10-08). Do not restore the unused `worker_name` field or rewrite its applied migration.

### Sign-in rate-limit diagnosis and known transport loss — 2026-10-08

See [rate-limit and transport evidence](app-authentication-managed-acceptance-history.md#sign-in-rate-limit-diagnosis-and-known-transport-loss--2026-10-08); preserve safe provider-declared backoff and inspect-first unknown effects.

## Stop condition and completion report

Stop once the new App-owned authentication building block is proven through its supported Working/Live lifecycle. Do not add dashboard users, reset email, roles, invitations, social auth or MFA. Discovered independent defects become scoped follow-ups, not an expanding acceptance implementation.

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
New source and deployed identities:
Retained / retired / migrated proof map:
Working signup/login and two-user isolation:
Source/D1 recovery:
Independent Live identity and subsequent release:
Retired endpoint proof:
Debug residues: removed / retained with owner / unresolved:
```
<<<<<<< HEAD
## Superseding design rule

Tasks 307/308 were cancelled/reset after Task 306. Task 313 and Tasks 314–318 are the normative account model. No /setup, codes or MCP account creation. Run the real dashboard/BFF/Platform/App/D1 end-to-end journey and keep deterministic UI mock evidence distinct from hosted proof. Acceptance defects route to the smallest owning follow-up, not to broad changes here.


## Execution evidence — 2026-10-07

**Implemented:** explicit `tests/cloud/app-authentication.cloud.test.ts` journey
through real dashboard sessions/BFF/Platform/App; transient browser credentials,
pre-delivery and committed-response loss, concurrent different first-user
submissions with either winner accepted, reset/manual verification, checkpoint
physical recovery, two Live releases, secret settings inspection, separate users,
disposable Working signup enablement and owned cleanup. The old unauthenticated
App regression was removed from the optional DB suite; its shared release cleanup
and safe failure evidence now live in `tests/cloud/release-acceptance.ts`.
The later phases are implemented but **have not been reached or passed**.

**Local gates:** `corepack pnpm check` passed **27/27 tasks and 1,811 tests**
(2m37.666s); log `/tmp/task310-check-final.log`. Subsequent harness edits were
checked separately with tooling typecheck and static validation. Initial
sandbox-only execution failed because workerd could not listen on localhost;
Doppler preflight initially could not read the system keychain. Host-access runs
resolved those prerequisites. An earlier host gate's static step overlapped
unfinished harness edits; that failure remains `/tmp/task310-check-host.log`.
No meaningful assertion, runtime clock, retry or concurrency policy was weakened.

**Matching development publication:** full `deploy:development` succeeded after
the deterministic gate; log `/tmp/task310-deploy.log`. Checkout release:
`37477586f450b228b4ceaa048c1e97f5de616cbf`. Auth version
`e5b312ab-b738-4a08-81ba-b030d987f077`; Platform initial publication
`0b16803e-5162-4b67-9bb2-7cffe2b465dc`; Dispatch
`1c46a6d4-9fbd-4bb7-8bb0-b07b78ec97e6`; preview
`db231c22-0345-4f5e-a443-36f5da4b275c`; dashboard
`ec831cef-d535-482f-96c6-05cf400bc73e`. Native image digest:
`sha256:36c1e0cfe4767fbf6f52de3ea198c880634636e5f3b398248131cd298eeea090`.
No production-environment publication or database reset occurred.

**Missing deployment prerequisite resolved:** read-only inspection found the App
root absent from both `platform/dev_ops` and the development Platform Worker.
Generated 48 cryptographic random bytes, stored only the base64url root in
Doppler `dev_ops`, confirmed the exact accepted value privately, and removed the
mode-0600 upload fixture. Wrangler then projected only
`VIBEEASY_APP_AUTH_ROOT_SECRET` to Platform. This secret update supersedes the
initial Platform version above. No root/derived value was printed, committed,
forwarded to another Worker, or placed in cloud-test config. Preserve this root;
rotation is not a beta operation. The bootstrap guide now records this prerequisite.

**First hosted failure:** fresh Project `prj_01m4ch33cnf3cv4qyd9atfyw1a`, run
`e2e-04c5140f0376`; log `/tmp/task310-cloud.log`. Public Project creation and real
dashboard login/passive Settings passed; Live creation was disabled and no
production D1 existed. `workspace.ensure` returned `workspace.outcome_unknown`
before any App credential generation. Error
`dbc9ec51-f6bd-4de1-94c6-4c2eb57662dc`, operation
`7981ffa9-2ffe-4362-9b3d-cfa5487b5b22`. Telemetry reports
`workspace_ensure.local_d1_migration`, 117,807 ms workspace duration,
8,106 ms phase duration and 2,255 ms remaining budget. The retained nested cause
is `command_completion_unknown`. This identifies phase/uncertainty, not a root cause.
Private diagnostics: `/tmp/task310-first-failure-diagnostics.json` and
`/tmp/task310-first-failure-raw.json`.

**Unchanged fresh reproduction after verified cleanup:** Project
`prj_01m4chaeynfesajat8kjqtpn8x`, run `e2e-1d48f8b0f841`; log
`/tmp/task310-cloud-reproduction.log`. Again stopped at `workspace.ensure`, before
App credential generation. Error `99e651e0-b0be-48ca-9d57-01d3d218a3dc`;
telemetry reports `workspace_ensure.dev_server_readiness`, 120,079 ms workspace
duration, 6,718 ms phase duration and zero remaining budget. Private report:
`/tmp/task310-reproduction-diagnostics.json`. No uncertain ensure was replayed
on either Project, and no timeout/retry/sleep/worker cap was changed.

**Cleanup:** both receipt-owned runs reported zero cleanup failures. Independent
PostgreSQL/provider inspection is recorded in `/tmp/task310-independent-cleanup.log`.
No checkpoint, Live release or App password was created. Provider instance
metadata may remain after physical stop; absence is not claimed from destruction
acknowledgements alone.

**Diagnostic tooling limitation:** the ordinary `pnpm diagnose` entrypoint failed
with `ERR_MODULE_NOT_FOUND` for `scripts/diagnose/cli.js` on Node 24.19.0. Invoking
the existing `runCli` through `pnpm exec tsx` worked. The first reproduction lookup
preceded telemetry ingestion and returned not-found; a later read-only lookup found
the event. Neither limitation was hidden or fixed as unrelated Task-310 scope.

**Research:** current Better Auth cookie/email-password documentation checked
against App Better Auth 1.7.7 / adapter 1.7.6; Wrangler commands checked against
4.147.0; D1 import/export constraints checked; Doppler CLI guide and installed
3.76.6 upload help checked before secret provisioning. Documented cookie/secret
mechanisms are distinct from hosted authentication proof, which is still pending.
Sources: [Better Auth cookies](https://better-auth.com/docs/concepts/cookies),
[email/password](https://better-auth.com/docs/authentication/email-password),
[Wrangler](https://developers.cloudflare.com/workers/wrangler/commands/),
[D1 export](https://developers.cloudflare.com/d1/best-practices/import-export-data/),
[Doppler CLI](https://docs.doppler.com/docs/cli).

**Docs impact:** testing/local-development now describe the explicit hosted
journey and its limits; Doppler bootstrap documents Platform-only App root setup;
queue/parent/task records preserve the blocked acceptance and owning follow-up.
All hosted authentication acceptance checkboxes remain open. Task 319 owns the
cold-start correction and is now complete; Task 310 is being rerun through full owned cleanup.

## Cookie namespace correction and further acceptance — 2026-10-07

The earlier “later phases not reached” and Task-319 closure statements above are
historical checkpoints. Both tasks remain in progress pending full hosted proof.
The final 90-second readiness deterministic gate passed 27/27 tasks, 1,812 tests,
in 3m4.732s (`/tmp/task319-readiness-check-final.log`). Hosted startup succeeded,
but two fresh owned browser runs failed separate navigation/semantic waits;
Task 319 preserves their exact clock/evidence and cleanup.

A concrete independent defect was found: App Better Auth 1.7.7 used its default
`better-auth` cookie prefix, while the preview proxy intentionally strips that
namespace as platform authentication. App authoring now uses `vibeeasy-app`
through the supported `advanced.cookiePrefix` option. Platform-cookie stripping
and host-only cookies remain intact. Real D1/workerd authentication passed 5/5,
including exact secure cookie name and existing session/user isolation.
Evidence: `/tmp/task310-cookie-auth-runtime.log`.

After the fresh owned run's verified cleanup, read-only development and local
queries both proved zero active/archived App-v1 Project references. Evidence:
`/tmp/task310-cookie-precondition-development.log` and
`/tmp/task310-cookie-precondition-local.log`. The exact retained manifest and Git
SHA were regenerated using the existing Task-309 procedure; additive migration
0018 locks Project writers, rechecks zero references and the exact prior source
reference, updates only source_ref, and restores the immutable-version trigger
in one transaction. No existing Project is migrated and no App v2 or fallback
is introduced. Real PostgreSQL tests separately exercise active/archived vetoes
for both artifact transitions and applied-history replay.

The human subsequently explicitly authorized +30 seconds on runtime/acceptance
timeouts and 1-CPU compute. Current budgets and instance ownership are documented
in `docs/configuration.md`. The final hosted proof is still pending. All temporary
browser/process diagnostic instrumentation has been removed from repository code.

## Resumed inspection — 2026-10-08

The handoff changes are committed in `2a3dc33`; the resumed checkout is `f83bf28`.
Read-only inspection found the latest Platform deployment is secret-change version
`6530ade7-b470-413a-9d4f-bb87327dfd0b`, with no completed code publication after
`6cf57953-8ada-4c56-90bc-606a40f8828d`. Authenticated exact registry HEAD inspection
returned 200 for Project image
`sha256:8676f8c70f723ec46b0679a9821373c31f1ab160c1054170f75fa9feaa78a859`
and 404 for build image
`sha256:09ed5d5163d067538bad03376c380ce0715b6a7f3b713df47239dca8c5b9790a`.
Evidence: `/private/tmp/task310-resume-deployments.log`,
`/private/tmp/task310-resume-images.json`, and
`/private/tmp/task310-resume-manifests.log`. Registry credentials stayed in memory.

Both resumed publication attempts stopped before upload while reading OpenTofu
state: system DNS returns `ENOTFOUND` for the account's R2 hostname, while public
DNS resolves it. Cloudflare API/registry system DNS succeeds. Evidence:
`/private/tmp/task310-resume-publication.log` and
`/private/tmp/task310-resume-publication-2.log`. No hosted test or new fixture
started. Matching development publication and the full journey remain required.

Source review caught a harness regression from the App cookie-prefix correction:
the second-user context's old negative `better-auth` filter also copied the renamed
App session. The harness now copies only `__Host-ve_preview` and asserts exactly
one cookie. This preserves genuine independent-user admission and isolation.
Tooling typecheck, focused Biome and documentation checks passed. The full
deterministic gate passed 27/27 tasks with no cache in 2m51.654s;
evidence: `/private/tmp/task310-resume-check.log`.
No product clock or assertion was weakened. A final system-DNS check still
returned `ENOTFOUND`; the tasks remain open and hosted acceptance has not started.


## Network recovery and hosted regression — 2026-10-08

After the network change, matching development publication completed:
Platform `c13fc42f-0a42-4781-bf38-401211f2207b`, Dispatch
`8bcc4516-f512-47e9-b937-7bb5d7ccbe92`, Preview
`69430b72-75be-4236-bc25-f38110c2e2c2`.
Evidence: `/private/tmp/task310-network-publication.log`.

Run `e2e-f6e32a1a0686` lost its client connection during ensure; server telemetry
records successful ensure in 106,857 ms. No mutation replay was attempted, and
owned cleanup verified zero residue. This does not establish the connection
failure's cause. Evidence: `/private/tmp/task310-network-cloud.log` and
`/private/tmp/task310-network-diagnostics.json`.

Fresh run `e2e-2befc1d6c24d` passed fresh Working startup, closed signup, health,
passive Accounts Settings, first-user concurrency/lost-response verification,
Working login/origin/cookies and password reset. Checkpoint capture succeeded,
but recovery after physical destruction failed with
`snapshot_restore_import_failed` in `workspace_ensure.development_db_restore`.
The operation retained 195,231 ms of budget; this is an import defect rather than
an exhausted clock. Evidence: `/private/tmp/task310-network-cloud-reproduction.log`
and `/private/tmp/task310-recovery-error.json`.

Pinned Miniflare's combined export creates each table and inserts its rows before
creating later tables. Populated App authentication data therefore references a
parent table before its creation. The native App regression reproduced the same
failure. Export now captures schema and data separately under the existing writer
quiescence, creates all tables and indexes before data, and defers triggers/views
until after data to prevent trigger replay. Final SQL remains bounded and hashed.
The native regression includes populated user/account/session/Notes data and an
audit trigger. The corrected focused native test passed in 148,046 ms; owned
cleanup verified four creations and zero residue. Evidence:
`/private/tmp/task310-app-trigger-index-native-final.log`. No runtime clock increased.

The failed hosted run retains exact Project ownership because a production publish
outcome is unresolved. Cleanup must reconcile it through the canonical deployment
cancel/inspection path before deleting the owner. Empty HTTP request framing also
exposed a REST control defect: retry/cancel now accept an empty stream while
rejecting the first nonempty chunk. All 24 deployment-control PostgreSQL integration
tests passed (`/private/tmp/task310-empty-control-integration.log`). Snapshot
failure-path unit tests passed 11/11 (`/private/tmp/task310-schema-export-unit-final.log`).
Full corrected publication, retained cleanup, and hosted acceptance remain required.

The synthetic diagnostic identified an additional ordering invariant: App `user`
references `first_user_claim` through its unique token index. Deferring indexes
caused a foreign-key mismatch. Tables and indexes now precede rows; only triggers
and views are deferred. The final native proof retains the trigger assertion and
original 180-second bound. Temporary synthetic diagnostics were removed.

The corrected full deterministic gate passed all 27 tasks without cache in
2m47.319s (`/private/tmp/task310-recovery-check-final.log`). Tooling typecheck and
focused formatting passed. Development publication of the corrections is underway;
full hosted proof and retained deployment cleanup remain pending.


The D1 and empty-framing correction was published as Platform
`bf6b572e-2cf4-4c97-94ae-6172d08d35a4`, Dispatch
`a043f18a-9608-4a88-9857-008eba4023e1`, Preview
`da7b11fa-dcd6-4ebb-bfea-75811c662266`
(`/private/tmp/task310-recovery-publication-final.log`). Canonical cancellation
accepted the retained deployment, but exact inspection remained unresolved.
Safe provider metadata shows the exact candidate exists with matching tags and
five bindings: assets, D1, auth secret, origin and internal Accounts verifier.
Publisher inspection still counted only two auth bindings, rejecting the correct
third verifier binding. The count now follows verifier presence. The PostgreSQL
publisher integration suite passed 3/3, covering accounts disabled, auth without
verifier and auth with verifier (`/private/tmp/task310-publisher-verifier-integration.log`).
No candidate upload was repeated. Final gate/publication and cleanup are pending.

The final verifier correction gate passed all 27 tasks with no cache in
2m43.754s (`/private/tmp/task310-verifier-check-final.log`). Development publication
is underway before retained candidate reconciliation and fresh full acceptance.


Final development publication completed: Platform
`438d86e9-fa6f-439f-ad43-b0984abf39da`, Dispatch
`1e7765ed-a03a-4231-a740-4a0c3fe21945`, Preview
`83314758-70e5-4fb9-9a87-193058057412`
(`/private/tmp/task310-verifier-publication-final.log`). The final gate covered
1,815 tests. Inspection confirmed the existing candidate without another upload;
canonical cancellation reached `cancelled`. After an initial unresolved cleanup
attempt, ordered compute/provider/Project/user cleanup passed on the exact
receipt-owned Project (`/private/tmp/task310-verifier-owned-cleanup-diagnostic.log`).
A fresh full hosted acceptance is running
(`/private/tmp/task310-full-hosted-corrected.log`).

Fresh corrected run `e2e-46bcd51f0047` passed ensure/exact source/browser navigation,
but failed the initial closed-signup/public-health assertion before account
creation. Owned cleanup verified zero failures. Evidence:
`/private/tmp/task310-full-hosted-corrected.log`. This does not invalidate the
native D1 proof or establish a shared cause with prior browser failures. A fresh
unchanged-clock reproduction captures only pre-credential screenshots and bounded
status/DOM booleans; immediate phase output uses Vitest's supported console option.


The first two corrected-browser failures were subsequently located precisely:
`e2e-46bcd51f0047` and `e2e-055371c83c05` passed the App sign-in/closed-signup/health
checks, then failed the Dashboard Working first-user readiness assertion after
reload. The shared phase label had covered both checks. The harness now reports
the dashboard check separately. The failures' cause is still unknown, and the
assertions/timeouts remain unchanged; both exact owned cleanup barriers passed.

Run `e2e-513cfcc153e8` passed Dashboard Working readiness and all Working account,
concurrency, response-loss and reset checks. It proved actual source+authentication
D1 recovery after physical destruction, then successful first exact Live release,
public Live health, closed signup, Working/Live login isolation and secret-type/
root-isolation metadata. It failed the Dashboard Live first-user readiness assertion
before Live account creation. Cleanup verified zero failures and removed the SQL
snapshot. Evidence: `/private/tmp/task310-hosted-working-settings-diagnostic.log`.
A fresh same-clock run diagnoses the exact Live status boundary; no business
mutation is replayed on an uncertain outcome.

Run `e2e-fff68f9793d0` reproduced Working readiness failure. The independent passive
BFF read returned HTTP 200 with `state=unknown`, `reason=outcome_unknown`,
`capability=true`: the UI correctly withheld mutation admission. The private
pre-credential screenshot shows the matching unknown message. Cleanup passed.
Evidence: `/private/tmp/task310-hosted-live-settings-diagnostic.log`.

Account failure diagnostics now capture one classified semantic infrastructure
error at the composed service boundary, with a canonical Project ID and fixed
selection/invocation phase. Runtime response classifications include status,
content type, decoding and contract validation; raw App/SQL/provider errors and
credentials are excluded. Focused Platform typecheck, six runtime unit tests and
13 real PostgreSQL integration tests passed. Diagnostics were published before a
fresh same-clock run (`/private/tmp/task310-account-diagnostic-publication.log`,
`/private/tmp/task310-hosted-account-rpc-diagnostic.log`). No mutation retries,
UI polling or timeout changes were introduced.

## Live selection correction and obsolete field removal — 2026-10-08

Run `e2e-8ea17d36471e` passed Working accounts, concurrency, reset and physical
source/authentication-D1 recovery, then successfully published the first Live
release. The passive Live status returned HTTP 200 with `state=unavailable`,
`reason=target_mismatch`. Live selection incorrectly required the unused
`deployments.worker_name` field to match the owned candidate, while real
deployment orchestration never populated it. Fixtures had populated that field
and concealed the defect. The regression failed twice before removing the
predicate and passed all 12 account integration cases afterward.

The human requested removal of the obsolete field. It is removed from the Drizzle
schema and database fixtures; generated migration `0019_slimy_marrow` drops the
column without rewriting applied migration history. Contract tests rejecting
provider-shaped public fields remain. All 20 focused PostgreSQL account/observation
tests and the migration contract test passed. The final deterministic gate passed
all 27 tasks without cache in 2m41.33s
(`/private/tmp/task310-remove-worker-name-check-final.log`).

Compatible code was published before the hosted migration: Platform
`81ac667f-a3a0-4553-a99e-a0f23632cfb9`, Dispatch
`c3c5c2ed-e5ab-4089-83d8-759b3c19fe1f`, Preview
`45ab1ea7-b9db-468d-9747-cf30c6d426e0`
(`/private/tmp/task310-remove-worker-name-publication.log`). Read-only development
preflight found seven deployments and zero populated legacy values. Migration
verified column removal and preservation of all seven records
(`/private/tmp/task310-remove-worker-name-development-migration.log`). Local
PostgreSQL migration also passed. The fresh full hosted journey is running
(`/private/tmp/task310-hosted-no-legacy-field.log`); Tasks 310 and 319 remain open
until that required proof completes.


## Sign-in rate-limit diagnosis and known transport loss — 2026-10-08

Run `e2e-f3d8b3c0c0f9` passed physical recovery, first Live release, Live first-user
creation/sign-in and reset admission. It failed the subsequent new-password
sign-in assertion (`/private/tmp/task310-hosted-no-legacy-field.log`). The
unchanged-clock diagnostic run `e2e-ee071f806263` reproduced the exact sign-in
response: HTTP 429 with `Retry-After: 10`
(`/private/tmp/task310-hosted-login-status-diagnostic.log`). Both cleanup barriers
passed. Pinned Better Auth 1.7.7 implements a three-request/ten-second sign-in rule
before endpoint execution; App preserves its backoff header and already has real
D1 rate-limit proof. Official [rate-limit options](https://better-auth.com/docs/reference/options)
and upstream [security skill](https://github.com/better-auth/skills/blob/main/security/SKILL.md)
were checked. This is an observed rate-limit rejection, not a failed password reset.

The browser sign-in helper now checks HTTP 200/401 directly. An observed 429 must
render the rate-limit message and supply a valid one-to-ten-second `Retry-After`;
only then does it honor that provider-declared backoff and simulate one explicit
resubmission. A second rejection fails. Other errors, timeouts and unknown effects
are never replayed. No App policy, runtime clock, assertion clock or source
artifact changed. Temporary screenshot/status diagnostics were removed; tooling
typecheck, formatting and documentation checks passed.

The first corrected run `e2e-50f7bc7c4cc1` hit client `ECONNRESET` during physical
recovery, before Live. Read-only canonical telemetry independently proves
`workspace.ensure` operation `3282a69a-5688-4fa1-a15b-3681c324483b` succeeded and
reached `workspace.ready` in 43.8 seconds. Exact cleanup removed the Project and
snapshot with zero failures. Evidence:
`/private/tmp/task310-hosted-provider-backoff-final.log`,
`/private/tmp/task310-provider-backoff-transport-events.json`. Its lost-response
mutation was not replayed. A fresh complete owned fixture is running
(`/private/tmp/task310-hosted-backoff-clean-fixture.log`). Required final hosted
acceptance remains pending.

## Focused Live reset investigation — 2026-10-08

Expected / observed: committed reset must return empty HTTP 204 before the browser
acknowledgement is deliberately lost. Handoff run `e2e-51353b5bbc9a` reached
Live login but its fault-helper acknowledgment was invalid; no numeric response
was captured. First-failure evidence remains
`/private/tmp/task310-hosted-backoff-clean-fixture.log`.

Code: resumed clean HEAD `81fb8da`; prior fixes are committed. Temporary focused
`tests/cloud/live-reset-focused.cloud.test.ts` copies the canonical setup and Live
reset path, with fixed status/body-bound/transport/abort diagnostics only. Serving
Platform per handoff: `81ac667f-a3a0-4553-a99e-a0f23632cfb9`; exact catalog source
and candidate ownership are verified by the harness. Migration 0019 is applied.

Hypothesis: the strict reset acknowledgment fails at either the upstream HTTP
boundary or browser fault delivery, rather than password verification. HTTP 204,
empty body and successful abort disprove that failure on the selected fixture.
No clock-skew correction is supported by the earlier 32 successful signed probes.

Next expensive experiment: canonical cloud runner selecting only the focused Live
reset test. New evidence sought: numeric upstream status, empty/bounded body,
transport/abort distinction, then old/new password verification and session/note
continuity. Scope omits Working mutations/concurrency, physical recovery, second
release and signup-policy edits; complete Task 310 remains mandatory. Cheaper
local tests cannot establish the deployed BFF/dispatch/candidate boundary. Target:
authorized development, one receipt-owned Project/user/browser, one source+D1
checkpoint and Live candidate; expected several minutes. No production publication,
credential logging, reset replay, deadline change or fixture retention. Existing
ordered `cleanupAcceptance` settles workflows and removes exact owned resources.
Docs impact: task evidence only; temporary test is removed after diagnosis.

Actual focused result: run `e2e-7aae1f53ffc8`, Project
`prj_01m4e9exxsece8ee0sq9k62g5t`, deployment
`01a11c99-61d6-74ff-ad4f-8b0090a36652` passed the real Live reset path. Upstream
returned HTTP 204 with zero body bytes; abort succeeded. Honest browser unknown
state, preserved session/note, rejected old password and accepted new password
all passed. Evidence: `/private/tmp/task310-live-reset-focused-host.log`.
This rejects a deterministic reset-path failure on that fixture, but does not
explain the previous invalid acknowledgment or intermittent Working 401.
No product correction or signing/timeout change was made. Sandbox-only launch
failed on Doppler keychain access before any fixture; host-access launch passed
preflight. Temporary signing/clock and focused reset tests and diagnostic-only
prints in the complete test were removed after preserving this evidence.
Focused cleanup: verified true, zero failures, including the single SQL snapshot;
1/1 focused test passed in 278.80 seconds. Clean-candidate Biome and cloud tooling
typecheck passed after diagnostic removal.

Final hosted experiment question: do all Task-310 phases pass together with the
cleaned harness and existing published product? New evidence: isolated Live reset
strict acknowledgment/password/session proof passed with verified cleanup. Scope:
complete unmodified acceptance coverage, one fresh development receipt-owned
Project, two exact Live releases and physical recovery. No cheaper test can prove
integrated continuity/isolation. Expected roughly 8–12 minutes; existing ordered
cleanup is mandatory, including snapshot/candidates/D1/user/browser. No previous
unknown operation is replayed. Full deterministic gate is final acceptance only,
after a credible completed hosted candidate, rather than a diagnostic loop.

Superseding handoff evidence: the previously described running complete fixture
finished with invalid Live reset acknowledgment (`e2e-51353b5bbc9a`,
`/private/tmp/task310-hosted-backoff-clean-fixture.log`, 426.74 seconds); exact
cleanup passed. A later fixture `e2e-f7d35f93cca6` stopped in Working admission
with classified signed Accounts HTTP 401, error
`c141bb48-5f38-490a-bcfc-8a468f3ce8b1`, operation
`91f4b0ca-4faf-48d0-8d41-d0ef254b7ba4`
(`/private/tmp/task310-ack-boundary-working-events.json`); cleanup passed.
Two bounded disposable signing probes subsequently passed 8 and 32 requests,
respectively; the latter observed valid signatures, exact config/origin matches,
one nonce row and nearly the full strict expiry window. Both owned cleanups
passed (`/private/tmp/task310-accounts-clock-diagnostic.log`,
`/private/tmp/task310-accounts-nonce-diagnostic.log`). This does not establish
clock skew, relax expiry, or explain the intermittent rejection. Those copied
probe tests are now removed, with these safe evidence references retained.

Complete cleaned run `e2e-139416e20289`, Project
`prj_01m4e9ryqre47ssafppcb5f5fr`, passed Working accounts/concurrency/reset,
physical source+auth-D1 recovery, first exact Live release, Live create/login and
strict committed-reset acknowledgment/old-new password/session/note checks. It
failed on the second checkpoint before second release, error
`aafa901a-a3d4-43ba-9127-bf3326d71c41`, operation
`c01fb439-7293-4bfd-a0f5-c641d56ebd3b`. Duration 384.88 seconds; owned cleanup
verified true, zero failures, including one SQL snapshot. Evidence:
`/private/tmp/task310-clean-final-hosted.log`.

Read-only telemetry identifies `role_identity_unknown` in checkpoint preparation,
only 1,721 ms into checkpoint, rather than a deadline or SQL snapshot failure.
Evidence: `/private/tmp/task310-second-checkpoint-events.json`,
`/private/tmp/task310-second-checkpoint-error.json`,
`/private/tmp/task310-second-checkpoint-safe-locations.json`. Last successful
boundary: server source read/write; first failing: checkpoint dev/semantic role
quiescence. No unknown checkpoint was replayed. Earlier Tasks 220/252 record this
same intermittent native classification; those historical passes did not explain
it. Current native identity code still correctly fails closed for PID reuse or
unverifiable command-line identity.

Next focused cloud experiment: one fresh App, startup, first checkpoint/restart,
identical server-source edit, second checkpoint, reusing existing bounded role
identity comparisons (birth/config match booleans, no argv/env/source). Hypothesis:
the managed restart or HMR transition leaves role identity unverifiable; matching
role identity and successful second checkpoint disprove deterministic failure in
this narrower sequence. Target development, one owned fixture, at most two
checkpoint-triggered releases, automatic exact ordered cleanup. New evidence:
first captured second-checkpoint classification/short duration; no speculative
product patch. Cheaper telemetry cannot distinguish the now-cleaned proc state;
existing unit/native identity tests cover the pure matching/reuse checks, but
cannot establish hosted `/proc` behavior at this observed intermittent boundary.
Scope omits authentication/browser mutations, physical recovery, candidate
continuity and signup-policy tests. One attempt; if it fails, stop and inspect
its fixed comparisons, rather than repeating a complete journey. Full gate deferred
until a credible complete candidate; temporary focused file removed afterward.

Focused checkpoint result: `e2e-2e0dbf4601a4`, Project
`prj_01m4eade26evjab9n0j466xst8`, passed both checkpoints after exact App startup,
managed restart and the same server source edit. Before/after edit, bounded
comparisons showed matching child/supervisor births and complete command identity;
no semantic role was present. Evidence:
`/private/tmp/task310-app-checkpoint-focused.log`. This rejects deterministic
restart/HMR identity failure on this narrower fixture; it does not attribute or
erase the earlier intermittent rejection. No supervision change is supported.
Focused checkpoint cleanup verified true with zero failures, including snapshot;
1/1 selected test passed in 257.91 seconds. Temporary checkpoint probe and the
new private telemetry-projection script were removed. Cloud tooling typecheck and
focused Biome passed after removal. Existing role-diagnostic helper belongs to
other accepted cloud suites and was reused without editing.

Next complete experiment: one fresh unchanged full hosted run after these two
focused boundaries pass. New evidence since the failed full run: same-edit second
checkpoint succeeded with exact identity comparisons; prior Live reset focused
and integrated proof succeeded. Purpose is still integrated Task-310 continuity
and final signup/privacy, not another diagnostic attempt. Complete coverage, same
development target/ownership, expected 8–12 minutes and ordered verified cleanup.
No product change, failed-operation replay, changed clock or arbitrary retry. If
this repeats the same unexplained checkpoint rejection, return to observation and
isolation rather than another complete run; no deterministic gate is run to debug it.

Unchanged complete run `e2e-880984187031`, Project
`prj_01m4eapmacfkktqdmmfa90v0xm`, again passed through recovered Working data,
first Live release and Live reset verification, then failed the second checkpoint:
error `fd6c0bc5-0da1-493f-a59d-6e87bec02d8c`. Duration 393.54 seconds, exact owned
cleanup verified true with zero failures and one SQL snapshot removed. Evidence:
`/private/tmp/task310-final-integrated-after-focused.log`,
`/private/tmp/task310-repeated-second-checkpoint-error.json`.
No further complete-journey repeat is justified at this unexplained boundary.

Reassessment / next exact experiment: the successful narrow two-checkpoint case
omitted physical recovery, whereas both complete failures followed physical
replacement. New variable: include first checkpoint, physical destroy, both
canonical ensure calls, same source edit and second checkpoint, with existing
bounded role comparisons after recovery/ensure/edit. Hypothesis: recovered role
identity differs at native proc/command matching. Matching comparisons and second
checkpoint success falsify that reduced causal sequence, requiring further
isolation rather than an unsupported fix. No account/browser mutations, Live
continuity or signup-policy coverage claimed. One new development Project with
receipt-owned checkpoint/release resources and existing exact ordered cleanup;
expected several minutes. Cheaper observation cannot recover destroyed `/proc`
state, and local/native semantics do not prove hosted recovery behavior. No image,
publication, timeout, signing or identity-policy change; no failed checkpoint replay.

Recovery-sized fixture `e2e-2edc69ccbae8`, Project
`prj_01m4eb5j7je58tcnhz0kav2qn6`, reproduced the second-checkpoint failure after
physical recovery. Before recovery source edit and before checkpoint, child and
supervisor births/config matched; after failure both role records were absent.
Error `674ffb06-aa9f-40e4-8ada-a326838a6ff0`, operation
`3aba433b-44c9-4cb6-8ab4-a4c6e2ccf57a`, retained classification
`role_identity_unknown`. Evidence `/private/tmp/task310-checkpoint-recovery-focused.log`,
`/private/tmp/task310-recovery-checkpoint-error.json`. The post-failure observation
may reflect fencing/recycling and cannot prove a successful stop. This confirms
a reproducible recovery-sized boundary, not the exact native cause.

Owning diagnostic correction: checkpoint dev quiescence now attaches fixed
inspection/shutdown/confirmation phases to the existing semantic error, retaining
the exact cause, unknown outcome and fencing behavior. Permanent purpose: identify
the first failed awaited boundary for operator diagnosis without command/output/
credential logging. Focused tests assert all three failures and no extra stop or
inspection. No new telemetry event, transport field, configuration, retry or
native image change. Docs impact: architecture observability contract.

Before development publication, final deterministic gate question: does this
small diagnostic change and cleaned harness preserve all local invariants? New
change: fixed error context plus focused assertions. Scope: required complete
uncached repository graph, no real provider tests; cheaper focused tests prove
attribution but cannot satisfy deployment validation. Target local owned fixtures,
expected ~3 minutes, built-in cleanup. Following pass, authorized development
Platform-only publication reuses unchanged native image inputs; no production
publication. Next cloud run remains only the reproducible recovery-sized test,
with this added safe attribution, rather than the entire journey.
The 56 selected quiescence/workspace/identity tests passed. Fresh deterministic
gate passed all 27 tasks, zero cache, 2m55.479s
(`/private/tmp/task310-quiescence-phases-check.log`). Recovery-sized fixture cleanup
verified true, zero failures including its SQL snapshot; duration 204.03 seconds.
Development publication now applies only the tested fixed phase refinement and
reuses existing images through the canonical launcher. Existing development
publication authorization applies; production remains excluded.
Development diagnostic publication completed; Platform
`51dcfb39-0887-4ac3-99a8-d6da0af0507c`, Preview
`9b98775a-23b6-48de-9127-71bed593abf4`. Evidence:
`/private/tmp/task310-quiescence-phases-publication.log`.

Next expensive experiment selects the same recovery-sized file against that
version. New evidence/change: fixed quiescence phase attribution, with prior
reproduced native identity failure. Question: inspection vs shutdown vs final
confirmation, or a different preparation boundary? One fresh development Project,
first checkpoint, physical replacement, same server edit, second checkpoint;
omits account/browser/full Live/sign-up proof. Same exact receipt cleanup and
no unknown mutation replay. Expected 3–5 minutes. Cheaper local regression proves
phase projection but cannot identify the deployed recovered role failure.

Attributed recovery fixture `e2e-9da0f7af5c0e`, Project
`prj_01m4ebrz53fv2vk4jzvy85fjea`, unexpectedly passed both checkpoints with
physical recovery. Duration 257.66 seconds, owned cleanup verified true/zero
failures including SQL snapshot. Evidence:
`/private/tmp/task310-recovery-checkpoint-phase-attribution.log`. The phase-only
change did not alter native supervision and is not a causal fix. The inconsistent
result preserves an intermittent/scheduling-dependent failure hypothesis.

Bounded timing comparison, one additional recovery-sized run only: remove the
successful-path `workspace.exec` identity probes, preserving failure-only
observation. Variable: immediate checkpoint after source edit as in full journey,
versus extra native commands in the successful reduced probe. Prediction: a
failure with a fixed quiescence phase narrows the race; another pass rejects
reliable probe-induced masking. One fresh owned development Project/two possible
release intents; same deadlines, exact cleanup, no failed mutation replay.
Expected 3–5 minutes. Cheaper local tests cannot reproduce the hosted recovery
scheduling. Stop this comparison after that one sample, inspect evidence before
choosing next work; do not blindly repeat complete acceptance.

Immediate comparison `e2e-d2272cc75c80`, Project
`prj_01m4ec22wzem8btage5hj28ave`, stopped at initial ensure with client
`ECONNRESET`, before first checkpoint. Canonical telemetry independently proves
ensure operation `52d9bdb7-dcf6-4ff4-962f-c6eac91b81a6` succeeded in 54,915 ms;
its response loss was not replayed. Cleanup verified true with zero failures.
Evidence `/private/tmp/task310-recovery-checkpoint-immediate.log`,
`/private/tmp/task310-immediate-comparison-transport-events.json`. The timing
comparison is inconclusive and ended; it never sampled the target boundary.

The useful reduced journey is now a proper documented regression,
`tests/cloud/app-checkpoint-recovery.cloud.test.ts`: exact App startup, first
checkpoint, physical replacement, cold/warm ensure, same server edit and distinct
second checkpoint. All probe invocations are removed; fixed phase/failure evidence
and exact ownership cleanup remain. Docs/testing documents its limited coverage.
This is task-owned durable coverage rather than a temporary debug harness.

Next sample: that exact selectable regression, one fresh development fixture,
with no successful-path instrumentation. New evidence: prior attempted immediate
path failed before the target due transport loss; server success and cleanup are
confirmed. Question remains whether recovered quiescence fails at inspection,
shutdown or confirmation under the original immediate-edit ordering. No prior
ensure/checkpoint is replayed, no clock changes; expected 3–5 minutes and exact
ordered cleanup. No full authenticated journey or deterministic gate repeated.
=======
>>>>>>> 75fb0d63929be0a37ab23f3d7fc670915988438d
