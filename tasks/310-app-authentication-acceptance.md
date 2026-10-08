# Task 310 — App Authentication Working/Live Acceptance

**Status:** In progress — Task 319 cold-start correction and fresh hosted readiness passed; full corrected account/recovery/Live acceptance is running.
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
