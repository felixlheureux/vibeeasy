# Task 528 — Retain Auth Session Database Failure Origins

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [527](527-retirement-reconciliation-cause-preservation.md), [460](460-auth-infrastructure-failure-diagnostics.md), [461](461-request-database-cleanup-cause-preservation.md), [469](469-oauth-provider-failure-diagnostics.md)
**Open questions:** none

## Goal

Make an infrastructure failure during Better Auth session lookup privately diagnosable before the pinned library discards its original error. Both HTTP and direct page/API calls must retain the useful database cause. [470](470-remaining-error-visibility-acceptance.md) confirmed the gap with real PostgreSQL; completed 460/461/469 did not cover this upstream session catch.

## Scope

Auth-owned composition/adapter boundary in `apps/auth/src/auth.ts`, the existing `failure-capture.ts`/request capture owner if needed, and `apps/auth/tests/admission-lifecycle.integration.test.ts`. Add a small Auth-owned boundary module only if necessary. Update the Auth section of `docs/beta-defect-runbook.md` and relevant implemented architecture guidance. No auth replacement, trust bypass, provider patch/upgrade, raw logger, generic database framework or new observability sink. 470 owns development rollout and matched hosted evidence; production is excluded.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), [docs index](../docs/README.md), [debugging](../docs/debugging.md), [testing](../docs/testing.md), [external research](../docs/external-dependency-research.md), [code architecture](../docs/code-architecture.md), [461](461-request-database-cleanup-cause-preservation.md), [469](469-oauth-provider-failure-diagnostics.md) and 470's failed audit. Trace `createAuth` → pinned Drizzle adapter/session read → Better Auth `get-session` internal catch → direct API or router → request-owned capture. Inspect real page consumers in `apps/auth/src/pages.ts` and request aggregation in `apps/auth/src/index.ts`.

Pinned Better Auth/Drizzle adapter 1.7.7 is authoritative implementation evidence: `dist/api/routes/session.mjs` catches non-API errors, invokes its disabled logger, then throws `FAILED_TO_GET_SESSION` without the original cause. Direct calls also bypass router `onAPIError`. Check current official adapter/error documentation and installed types before selecting the smallest supported upstream interception; do not enable arbitrary framework logging.

### Ownership and later redesign

527 is the queue predecessor; the technical baseline is completed 460/461/469. [460](460-auth-infrastructure-failure-diagnostics.md) covers admission/readiness and errors that reach the supported framework callback; 461 preserves action/close causes already delivered to the application; 469 covers the separate OAuth provider/validator boundary. This task intercepts the earlier **Better Auth session database read** whose original exception never reaches those owners. Preserve their proof and reuse request-owned aggregation rather than adding another capture layer.

Keep this interception Auth-owned and compatible with [519](519-owned-postgres-connection-primitive.md)–[522](522-retire-custom-postgres-client.md): no pg subclass, query/connect/end override, private driver field or generic database instrumentation. [520](520-auth-owned-database-lifetimes.md) migrates connection ownership while retaining this regression; [517](517-shared-backend-diagnostic-primitives.md) shares only proven diagnostic mechanics. 470 accepts this correction; [525](525-backend-simplification-acceptance.md) verifies it after the redesign.

## Decisions and invariants

Capture the original infrastructure exception at an Auth-owned supported boundary before library reduction, through the existing bounded targeted-redacted request owner. Preserve public session denial/unavailability behavior and original exception propagation; diagnostics never authorize anonymous fallback, mutation replay or revocation claims. Do not log SQL, bind parameters, cookies, passwords, tokens or user records. Expected absent/expired/invalid sessions stay quiet. A failure must not become duplicate defects across adapter/framework/page/cleanup paths, and capture failure must not change auth behavior. Mechanism and small module placement are delegated within those constraints.

## Behavior and acceptance

- [x] AC1: Real signed session plus actual database infrastructure rejection retains its original useful cause and source frame in the private SDK envelope through direct `auth.api.getSession` and HTTP `auth.handler`.
- [x] AC2: Page session consumers share that diagnostic path; HTTP/direct/page response and auth semantics remain fail-closed, with no fabricated successful session or rollback claim.
- [x] AC3: Absent/invalid/expired sessions and ordinary invalid credentials remain quiet; database exceptions remain observable without duplicate defects for one occurrence.
- [x] AC4: SQL/parameter/session/credential canaries are absent beside positive retained-cause assertions, including combined action/cleanup failure and capture-sink failure.

| Scenario | Proof owner |
| --- | --- |
| Ordinary admitted signup, valid cookie, separately closed real PostgreSQL client, direct and HTTP session reads | Existing Auth integration suite plus actual SDK envelope |
| Sign-in/authorize page session failure and expected denials | Existing OAuth page/admission integration suites |
| Sink failure and action-plus-close failure | Existing request capture/lifecycle proof; extend narrowly where semantics change |

## Implementation plan

### Milestone 1 — Preserve session origin before library normalization

Restore the minimal failing case from 470 in the existing integration owner. Select and implement the supported Auth-owned interception, preserving the original thrown error and request capture/aggregation behavior. Prove direct/HTTP cause fidelity, quiet expected results and capture failure isolation before migrating any other consumer.

### Milestone 2 — Verify page and cleanup handoff

Exercise the actual existing page request scope and dual-failure capture path, add only missing assertions, and reconcile runbook wording with demonstrated behavior. Review source diff and cleanup before the required final gate.

## Removal and documentation

Replace the session origin-loss behavior without a parallel auth mechanism or raw logging fallback. Keep all existing admission/OAuth/session/cleanup assertions. Update the Auth runbook to name the implemented phase and bounded origin, explicitly leaving hosted retrieval to 470.

## Verification

| Gate | Command / owner |
| --- | --- |
| Focused | `corepack pnpm --filter @vibeeasy/auth exec vitest run --config vitest.integration.config.ts tests/admission-lifecycle.integration.test.ts tests/oauth-pages.integration.test.ts` with Docker/real PostgreSQL |
| Affected | `corepack pnpm --filter @vibeeasy/auth test:unit`, `corepack pnpm check:architecture`, `corepack pnpm docs:check` |
| Final deterministic | Fresh `corepack pnpm check` on the clean candidate |
| Hosted | 470-E: match actual source/caller events and source frame for session-read infrastructure failure after final development rollout |

No mocked PostgreSQL/Drizzle, skipped/zero-selected proof, timeout changes or provider mutation is needed for the local reproducer.

## Completion and delivery

Follow [task delivery](../docs/task-authoring.md#completion-and-git-delivery). Commit as `528-auth-session-origin-diagnostics` to the established target, push and verify remote inclusion. Then resume 470; no acceptance verdict is implied by this child.

## Completion record

Planning baseline (preserved): 470's 2026-10-15 audit at `74e94991723dfe57070553e43a2d30e344aa5d2c`, Node24.19.0/pnpm12.5.1, Better Auth1.7.7 and real PostgreSQL18-alpine Testcontainers. Ordinary admitted signup returned200. A separately created real client completed `SELECT 1`, then closed. Using the real session cookie and `disableCookieCache: true`, direct `getSession` threw `Failed to get session`; HTTP returned500. The existing `authEvidence` helper observed zero SDK events for either entry and no `Client was closed and is not queryable` cause. The temporary positive-retention assertion failed (1 selected,21 excluded,8.56s), then the probe was removed. Fixture afterAll and Testcontainers teardown completed. Implementation and required task gates were pending at that baseline.


### Execution — 2026-10-15

Starting state: clean `main` at `91c7f93d` (527), established `origin/main`.
Node24.19.0/pnpm12.5.1. No unrelated changes.

Research: official [adapter guide](https://better-auth.com/docs/guides/create-a-db-adapter),
[options](https://better-auth.com/docs/reference/options),
[hooks](https://better-auth.com/docs/concepts/hooks) and
[1.7.7 release](https://github.com/better-auth/better-auth/releases/tag/v1.7.7)
checked against installed Better Auth/Drizzle adapter1.7.7 types/source.
The supported database factory returns a typed DBAdapter. Pinned `findSession`
uses its `findOne(model: session, join: user)`; `get-session` replaces non-API
errors without cause. Wrap only this read at Auth composition, preserving the
original exception, no query/driver override or raw framework logger.

Diagnostic hypothesis: capturing the session adapter rejection before upstream
normalization will retain the source for direct and HTTP callers; existing request
aggregation owns cleanup and final delivery. Real signed signup and separately
opened/closed PostgreSQL is the smallest meaningful reproducer; mocks cannot
prove the actual library reduction. Initial sandbox run failed Docker socket
preflight (zero tests); rerun with socket access selected two real cases, both
failed with zero SDK events (5.96s). Fixture cleanup and Testcontainers teardown
completed. The adapter interception is the one coherent correction.

The first corrected run retained one event and the real cause per entry but
failed the source-frame assertion: the existing SDK allowlist correctly drops
local TypeScript filenames. No privacy rule changed. The retained regression
now builds the actual Auth factory as `entrypoint.js`, keeping Better Auth,
Drizzle and Sentry package identities shared with the runner. Initial artifact
imports exposed workspace TS resolution and pg CommonJS/ESM resolution; the
established Node build banner plus bundled workspace/pg source resolved the
harness without product changes. Temporary artifact directories were removed by
teardown after each run. Focused seven-case proof passed (7.30s).

Affected real PostgreSQL/workerd suite: admission lifecycle28/28 and OAuth pages8/8
passed (20.86s); Auth unit29/29, architecture316 source files and docs checks passed.
Initial tsc found missing contextual parameter types on the union database option;
explicit pinned factory parameter/return types corrected that; tsc then passed.

Pre-final gate question: does this candidate preserve all deterministic repository
boundaries beyond Auth? New evidence is the full affected pass plus unit/type/static
proof. Only the required fresh root gate answers integrated acceptance. Target is
local Node24/Docker, no cloud/provider mutation or deployment. Existing runner
owns its temporary PostgreSQL/workerd fixtures; owned bounded log stays in /tmp
until the result is recorded, then is removed. No timeout/retry/concurrency change.


Final fresh `corepack pnpm check`:32/32 successful,0 cached,7m8.823s.
All normal local build/type/Worker/PostgreSQL/SDK/UI/static owners passed.
No hosted or CI claim; 470-E owns development rollout, matched ingestion and
source-map retrieval. 513 remains suspended; no deployment performed here.

AC1: retained actual closed-client cause plus real compiled `entrypoint.js`
coordinates through direct and HTTP Better Auth session lookup in SDK envelopes.
AC2: real sign-in/sign-up page and API request scopes retain the same origin plus
injected close failure in one occurrence; pages503/API500, no successful session,
new cookie or private cause in public responses. Existing OAuth pages8/8 retain
valid authorization/account-switch and invalid/absent-identity behavior through
real workerd/PostgreSQL. Authorize uses the same direct getSession/capture scope.
AC3: absent/invalid/expired sessions and existing invalid credentials/admissions
remain quiet; prior after-hook and close assertions retained.
AC4: source/cleanup causes survive while SQL, binds, exact email/cookie and password
canaries are absent; rejected console plus SDK transport preserves auth failure,
attempts the private envelope and reports the existing delivery-failure marker.

Docs impact: Auth runbook and implemented code architecture describe the supported
adapter interception, phase and request aggregation. Queue/parent/index now hand
back to 470 without certifying hosted acceptance. No auth/driver dependency,
configuration, retry, trust or connection-ownership change. No obsolete alternate
path remains. Open questions: none.

Debug residues: removed. Retained tests are permanent regressions, not probes.
Compiled artifacts are owned temporary directories with independent teardown;
scoped spies restored, Testcontainers/workerd fixtures closed by their owners.
Owned full-gate log removed after recording; no unresolved owned resources.
Remote refresh confirmed origin/main unchanged at the starting revision; completion
commit/push follows final docs/diff and post-cleanup focused checks. Delivery SHA
and verified remote result are reported in the final response.

Post-cleanup focused regression7/7 passed (8.26s;21 unrelated cases excluded).
Final documentation and diff checks passed. Final worktree audit contains only
nine declared task-owned source/test/doc/queue files; no temporary compiled
artifact, probe, log or unresolved cleanup remains.
