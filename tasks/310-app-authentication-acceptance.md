# Task 310 — App Authentication Working/Live Acceptance

**Status:** In progress — hosted Working authentication and physical source/authentication-D1 recovery passed; first Live deployment succeeded. Live account target selection corrected; final hosted journey remains required.
**Priority:** P0
**Parent:** [278 — App Authentication Beta Plan](278-app-authentication-recipe.md)
**Depends on:** completed Tasks 303–306, new Tasks 314–318, and cutover Task 309.
**Successor:** Task 287 Basic starter source under starter-family expansion.

## Type
Integrated acceptance. Architecture defects route to the smallest owning follow-up, then rerun.

## Goal
Prove authenticated App v1 end-to-end in real development infrastructure, including closed signup, dashboard-created first users and password reset, Working/Live secret isolation, user-owned data and session persistence.

## Scenario A — fresh App Working
Create fresh App Project through current public/dashboard path available at execution time.
Prove:
```text
App source includes Better Auth
Working starts unauthenticated at login
public signup link hidden
direct sign-up API rejected
/health remains public/read-only
```

## Scenario B — Working first user via human dashboard

Use real authenticated Project Settings → Accounts → Working. Dashboard browser generates 24 random bytes using Web Crypto, sets email/name, creates initial user through same-origin BFF → Platform → trusted App endpoint → Better Auth, and displays/copies credentials exactly once. Verify refreshed Settings shows existing user **without** password; no MCP tool/code/LLM sees it. Confirm Working login/logout and host-only/HttpOnly/SameSite/Secure cookie behavior.

Inject committed-but-lost responses, two concurrent different first-user attempts, D1 claim recovery and wrong target/replay; only the authoritative target operation proof permits a success claim. Test explicit no-user same-password retry and unknown state. Reset password from dashboard; verify old password fails new login and new password works, unknown reset remains unknown without credential verification; session revocation claims require actual proof.

## Scenario C — two-user isolation
For deterministic App/Worker tests with signup temporarily enabled in test-only source fixture or using server test setup, prove two users cannot read/write each other's Notes.

Do not change production signup policy merely to create second Live test user.

## Scenario D — checkpoint/recovery
Create Working note/user session data, checkpoint, physically replace Sandbox, restore.
Prove Better Auth user + owned note persist in development DB checkpoint.
Session cookie may require re-login if browser/session timing changes; database identity must recover.

## Scenario E — first Live release and isolation

Checkpoint/release exact App. Verify distinct Live BETTER_AUTH_SECRET/origin and isolated users, D1 and sessions. Before a Live release, Accounts Settings cannot provision Live; opening Settings never creates Live D1. No Working account appears in Live, even if the email matches.

## Scenario F — Live first user from dashboard

After confirmed active Live App/DB, use dashboard Accounts → Live and create a separate first user with a distinct browser-generated password. Verify Live login/logout/protected Notes and reset from the dashboard; the Working password/account does not authenticate to Live. Test current-active deployment selection, target mismatch and no forwarding of human control cookies to App.

## Scenario G — subsequent Live release
Release a code-only change retaining auth schema.
Prove:
```text
same persistent production D1
same derived Live auth secret
existing Live user can still log in / existing session remains valid where Better Auth cookie lifetime permits
owned note persists
```

## Scenario H — source signup policy change
On disposable Working source, edit PUBLIC_SIGNUP_ENABLED=true and verify public signup appears/works in Working.
Do not make this part of retained App default.
Restore/discard fixture after proof.

## Secret/privacy checks
Search bounded logs/results/telemetry and inspect candidate settings:
```text
root secret absent
derived secret value absent
password absent
setup codes absent entirely, since no MCP bootstrap code exists
provider settings mark secret without value
```

## Security/browser acceptance
Prove CSRF/origin behavior under Better Auth defaults/exact trusted origin, login forms on mobile/desktop, keyboard/focus, error states, and no open redirect in post-login navigation.

## Cleanup
Exact Project/provider fixture cleanup only after diagnostics.

## Acceptance criteria
- [ ] fresh App is login-protected;
- [ ] public signup closed by default and API-enforced;
- [ ] Working user is created by the dashboard with browser-only password, once, without MCP;
- [ ] auth users/Notes recover with Working DB checkpoint;
- [ ] two-user ownership isolation passes;
- [ ] Working and Live secrets/users are isolated;
- [ ] separate Live user is created by the dashboard only after a confirmed release;
- [ ] subsequent release preserves Live auth/data;
- [ ] source-level signup enablement works when deliberately edited;
- [ ] reset password and lost-response/concurrent create cases pass;
- [ ] internal request signature/replay and target security are proven;
- [ ] no root/derived secret/password leakage and no projects.accounts.bootstrap tool;
- [ ] browser/security/full gates pass;
- [ ] owned cleanup verified.

## Stop condition
Stop when App v1 authentication is beta-ready. Do not add reset/email/social/2FA.

## Completion report
```text
Fresh App Project:
Working login/signup-closed proof:
Working dashboard create/reset:
Password boundary proof:
Session/cookie proof:
Ownership isolation:
Checkpoint/recovery:
Live secret/origin proof:
Working→Live data isolation:
Live dashboard create/reset/login:
Subsequent release/session/data:
Signup-policy edit proof:
No-leak proof:
Accessibility/mobile:
Cleanup:
Full gates:
Failures retained:
```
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
