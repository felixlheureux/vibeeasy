# Task 333 — Reduce Notes Authentication Fixture Cost Without an Auth Bypass

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [332](332-content-correct-local-validation-cache.md), [324](324-test-performance-baseline-and-proof-inventory.md)
**Open questions:** none

## Goal

The original `e636888` audit predates App-owned authentication. At the 2026-10-13 review (`d0cdfa6`), `templates/app/tests/worker/notes.runtime.test.ts` deletes five tables in separate D1 calls and performs ordinary HTTP /api/auth/sign-up/email before each of four tests; signup returns the actual user ID and session cookie. Those tests mainly concern Notes validation, ordering, bounds and query errors. The auth suite separately verifies real login/cookies/user isolation/logout. Reduce preparation, not those proof obligations.

## Scope

Follow [queue.json](queue.json) and named prerequisites. Apply [323's current-baseline applicability and local execution cadence](323-test-performance-without-coverage-loss-plan.md#current-baseline-applicability--mandatory-for-every-child); this task changes only local validation.

### Scope and allowed mechanism choices

Expected: Notes test fixture lifecycle and safe ordered cleanup. May add a small helper under `templates/app/tests/worker/` using a supported Better Auth server/context API, or adjust an existing auth test only to retain an explicitly mapped journey—not to remove its cases.

Preferred decision order:

1. Prove safe isolated restoration of one legitimate authenticated seed using the installed test runtime; reuse only where per-test state is guaranteed.
2. Otherwise, use a supported minimal server-side test session fixture that still exercises production session lookup for each request, with an independent expired/wrong-user negative check.
3. If neither is supportable without relying on unstable internals/bypasses, retain real per-test login and optimize only ordered D1 cleanup calls. Record the limitation and measured benefit honestly.

Do not manually implement cookie signing, password hashing or a custom auth adapter for tests. Do not turn this into an App migration/runtime refactor.

### Stop condition / non-goals

Stop at safe test-only fixture cost reduction. No auth redesign, manual password SQL, weakened cookies, source secret, template re-publication, migration rewrite, provider credentials or forced unsafe reuse.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued — choose a fixture mechanism only after pinned runtime isolation is established.
**Priority context:** P0
**Parent:** [323](323-test-performance-without-coverage-loss-plan.md)
**Dependency context:** [324](324-test-performance-baseline-and-proof-inventory.md)
**Continuation:** Return to [queue.json](queue.json) after delivery; child/context pointers do not admit another task or hosted work.

### Required context / exact owners

Read parent 323, `docs/app-standard.md`, current test isolation rules and:

```text
templates/app/tests/worker/notes.runtime.test.ts   # expected change
templates/app/tests/worker/auth.runtime.test.ts    # full auth/owner/login proof to preserve
templates/app/vitest.config.ts
templates/app/tests/worker/env.d.ts
templates/app/src/server/auth.ts
templates/app/src/server/routes/notes.ts
templates/app/src/server/db/schema.ts
```

Inspect Better Auth's pinned session API/context and Cloudflare test storage behavior. The retained immutable App artifact/catalog is a separate source owner; do not regenerate its JSON, digest, initial SHA or migration because authoring tests change.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One outcome: the four non-auth Notes tests use the cheapest legitimate authenticated setup while preserving actual server session enforcement and all auth-specific coverage. Two or three milestones, primarily one test file and at most a small test-only helper. No Better Auth production changes, new session system or generated-template publication.

### Engineering-quality gate

**A/B — Authority:** production Notes requests must still pass through actual Hono routing, `requireUser`/`getSession`, Better Auth and real local D1. Reuse a supported test-only fixture path, not a mock of the authorization function or a special production header.

**C — State/isolation:** a fixture may amortize real login only if each test gets proven isolated/restored state under the installed Cloudflare plugin. Do not assume `beforeAll` data survives/reset behavior from Node Vitest. No cross-`it` cookie or user state produced by a preceding test. Avoid shared rate-limit/session mutations that make order matter.

**D — Trust:** synthetic credentials remain local test inputs. No tokens/passwords in snapshots, test logs, generated source or retained artifacts. A fixture account cannot authorize a different user's records. Never add an application `TEST_AUTH` bypass, permissive cookie parser, weakened session validity or direct password-hash SQL.

**E — External facts:** verify pinned Better Auth 1.7.7 and Cloudflare Vitest plugin 1.3.6 behavior from installed source plus [Cloudflare isolation guidance](https://developers.cloudflare.com/workers/testing/vitest-integration/isolation-and-concurrency/). Record whether the plugin restores beforeAll D1 state, isolates tests/files and supports the proposed helper. Current public docs may differ. If no safe supported amortization exists, preserve per-test login and limit this change to proven cleanup batching; do not invent provider internals.

**F — Constants:** keep production hashing parameters, session expiry, cookie flags, request bounds, rate limits, test deadlines and retries. Fixture IDs/expiry are local synthetic values only when a supported server API requires them; do not bypass real session validation by constructing unverifiable tokens.

**G — Proof mapping:** cheap fixture → actual authenticated Notes response; valid/expired/foreign identity → unchanged production session/ownership checks; full login journey → retained auth suite; SQL isolation → exact fixture state per selected test. UI redesign and public contract changes do not apply.

### Locked preservation inventory

All four Notes cases retain their complete assertion sets:

1. Normalized SQL-looking text and Unicode survives a real D1 insert; the response schema is parsed; two Notes list newest first; read is `no-store`; health remains correct.
2. Malformed JSON, null, whitespace-only text, overlong text and extra ID field reject without writes; oversized body returns 413, non-JSON 415; authoritative list and SQL count stay empty.
3. 105 rows seeded for the authenticated user produce only the newest 100, from note 104 through note 5.
4. Actual D1 table failure produces safe 500 responses for read and write, restores the table, and preserves safe 404 behavior for an unknown route.

Keep all existing auth.runtime.test.ts cases: ordinary signup and invalid/malformed/oversized input rejection, same-email uniqueness and exact password bytes/library-owned hashing, retired internal/admin/first-user-route rejection, unauthenticated Notes rejection, actual login and secure host-only HttpOnly cookies, two-user ownership, forged ownership rejection, logout invalidation scoped to the correct user, rate limiting, foreign origin rejection, sanitized database errors/no logs and missing runtime auth inputs. The old auth-signup-closed.runtime.test.ts and first-user bootstrap/recovery mechanisms were removed with their feature; do not restore them or forbid ordinary signup to satisfy this task.

At least one existing real HTTP signup → HTTP login → Notes read/write journey must still execute in full validation. A cheaper setup for a Notes-only test is not proof that password hashing or signup works; the retained auth owner supplies that evidence.

## Behavior and acceptance

- [ ] AC1: chosen fixture mechanism is supported by pinned Better Auth/Cloudflare isolation evidence;
- [ ] AC2: all four Notes assertion sets still execute through real Hono/session/D1;
- [ ] AC3: full actual password/login/cookie/ownership/logout and ordinary signup/input/uniqueness and retired-route security coverage remains;
- [ ] AC4: selected/reordered tests are isolated and invalid/foreign sessions still fail;
- [ ] AC5: no product auth bypass, weaker hashing, private logging or retained artifact mutation;
- [ ] AC6: measured setup-call reduction or justified conservative retention is recorded;
- [ ] AC7: App worker/standalone and fresh full gates pass with cleanup intact.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure/recovery cases

Missing/restored seed mismatch → fail closed, not anonymous fallback. Shared state pollution → fix fixture or retain original setup. Session expired/foreign user → production rejection remains. Table rename failure → exact table restored in finally. Fixture API unsupported after pin change → clear failure, never custom cryptography. Auth-specific regression → task fails even if Notes becomes faster.

## Implementation plan

### Milestone 1 — Measure and prove fixture lifecycle

Run Notes/auth files unchanged; count HTTP signup, password-hashing/session creation, any separate sign-in and cleanup calls separately from assertions. Inspect test storage isolation and the exact Better Auth API to choose the smallest legitimate mechanism. Demonstrate in a temporary focused probe that one test's Notes/session/rate-limit mutation cannot leak into another and that selected tests have all prerequisites.

**Gate:** unsupported restoration/session mechanics means fall back to the conservative option, not silent auth bypass.

### Milestone 2 — Implement bounded setup reduction

Refactor only the Notes fixture. Batch cleanup statements only in valid FK order and only when the pinned D1 API guarantees the required transaction/order semantics. Preserve ordinary auth/session/rate-limit tables and unrelated fixture state; do not globally truncate. The login/account identity used for Notes must be fresh/valid in the test's actual D1 view.

Preserve all four assertion bodies except necessary fixture variables. Ensure the full auth suite still owns an actual create/login-to-Notes journey. Keep cleanup on early setup failure and restore any renamed table even when an assertion fails.

### Milestone 3 — Isolation and negative authorization proof

Run each Notes title alone, the full Notes/auth files, the App worker project and a supported reordered run. Verify invalid/expired session does not authorize Notes and a different valid user cannot see/write another user's data through the actual route. Prefer reusing the existing auth negative cases plus a small fixture-specific proof over adding a duplicate broad matrix.

Count actual signup/log-in/cleanup invocations and compare same-scope samples. Report when only batching improved; do not claim all four signup/hash operations disappeared unless observed. Confirm no production code or retained artifact changed.

## Removal and documentation

### Documentation impact

Record lifecycle research, chosen fallback/optimization, old/new setup counts, the auth-coverage owner map and numerical coverage limitations here. Update App test guidance only if legitimate setup requirements changed. Generated-source distribution stays a separate explicit publication task.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder

```bash
corepack pnpm --filter vibeeasy-app exec vitest run --project worker tests/worker/notes.runtime.test.ts
corepack pnpm --filter vibeeasy-app exec vitest run --project worker tests/worker/notes.runtime.test.ts tests/worker/auth.runtime.test.ts
corepack pnpm --filter vibeeasy-app exec vitest run --project worker
corepack pnpm --filter vibeeasy-app check
corepack pnpm check:architecture
corepack pnpm check --force --summarize
```

Use the verified fresh path from Task 332; before it exists, ordinary `check` is uncached. Run standalone App check once at closeout to preserve portability, not after every fixture edit. No hosted/provider acceptance or retained catalog publication is authorized.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`333-notes-authenticated-fixture-cost-reduction`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary
