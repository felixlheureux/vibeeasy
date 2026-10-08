# Task 310 — App-Owned Authentication Working/Live Acceptance

**Type:** Integrated acceptance; only a bounded adaptation of the existing auth harness is included. Product/runtime defects route to the smallest owning follow-up.
**Status:** Complete 2026-10-08 — fresh deterministic and full hosted acceptance passed; exact owned cleanup verified. Tasks 347–350 completed under [346 — App-owned authentication simplification](346-app-owned-authentication-simplification-plan.md). The former dashboard-managed account acceptance is superseded by explicit human direction on 2026-10-08, not declared passed.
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

- [x] exact new immutable App source reaches genuine Working readiness and ordinary signup/signin/session/logout without privileged first-user behavior;
- [x] real browser cookie/origin/CSRF and server-owned two-user data isolation are retained;
- [x] populated normal authentication data and Notes survive actual source/D1 recovery;
- [x] independent Live signup/login and subsequent compatible release preserve the correct Live database, user/data and auth-secret semantics;
- [x] source-closed signup remains enforced, and retired App-administration paths are absent without breaking VibeEasy human security;
- [x] retained/retired proof map, fresh final gates, revision identity and privacy/cleanup evidence are complete;
- [x] no root rotation, old-Project policy/data rewrite, timeout shortcut, new security platform or hidden debug residue was introduced.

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

## Current implementation — 2026-10-08

Retained / retired / migrated proof map before harness adaptation:

| Historical harness phase/helper | Disposition and current proof owner |
| --- | --- |
| `credential`, `loseReply`, dashboard first-user race/status/reset/clipboard | Removed with retired feature; 348/349 local negative tests plus hosted retired-route probes replace reachability proof |
| `login`, `rejectedLogin`, `logout`, `cookieProof`, `privacy`, responsive widths | Retained on ordinary App UI and real session responses |
| Fresh closed baseline, later signup-enabled second user | Migrated to default ordinary signup with two clean user contexts; disposable false-policy variant retains direct API closure |
| Wrong origin, redirect confinement, protected Notes/health | Retained hosted representative checks; exhaustive invalid input, rate-limit, duplicate and server ownership cases remain in App workerd suites |
| Populated checkpoint, physical replacement, first/second releases, secret metadata | Retained through existing MCP/domain/provider paths and exact receipts |
| Working/Live separation | Migrated to distinct ordinary Live credentials; no Working user/data import |
| Failure diagnostics and `cleanupAcceptance` | Retained, with contexts closed before provider/database cleanup and uncertain mutations never automatically replayed |

Removed the accidental unresolved merge block from this active specification. Its historical managed-auth evidence remains in the byte-preserved history linked above; it cannot override Task 346.

Implementation and investigation evidence:

- Reused ordinary Hono/Better Auth and D1 plus existing OAuth/MCP/world/release fixtures; PostgreSQL source/deployment ownership and exact cleanup remain authoritative. No user seeding, forged session, first-user protocol, root rotation, clock increase, retry bypass or new provider architecture.
- Added independent login and complete lifecycle tests; the unfiltered file retains both. Second Working user and Live use isolated contexts. Physical recovery verifies both users/Notes, restored Git SHA and source policy. Later Live release checks the same D1, session and user/data. Deployed retirement probes use actual `/v1/control-panel/projects` Platform and `/api/projects` dashboard paths.
- Research: pinned Better Auth `1.7.7`, Playwright `1.63.0`, existing fixtures and library source; current [email/password documentation](https://better-auth.com/docs/authentication/email-password), [rate-limit documentation](https://better-auth.com/docs/concepts/rate-limit), [release notes](https://github.com/better-auth/better-auth/releases) and [isolated browser contexts](https://playwright.dev/docs/api/class-browser#browser-new-context). Pinned rate limiter sends `X-Retry-After`, not the historical harness's `Retry-After`; corrected only the confirmed-429 backoff helper.
- Focused App auth/Notes workerd: 15/15. Client: 17/17. Tooling typecheck, architecture, docs and whitespace checks passed. Initial sandbox invocation could not open workerd listeners/keychain; approved host-access invocation resolved this environment restriction.
- First deterministic candidate `corepack pnpm check --force`: 27/27 tasks, zero cached, 3m7.902s. App 33, retained starter 1, Config 33, Contracts 56, DB 6, Dispatch 12, dashboard 176, Auth worker 15/integration 13/unit 10, Platform unit 587/workerd 67/CLI 8/integration 451, root 308. Ordinary live-D1/static gate also passed.
- Readiness reports Auth/Platform serving release `5d7ba96b65e5267c673e3e2906b1061330472799`, contract 1. Catalog equals the exact Task-350 source reference before creation; successful hosted startup confirmed the canonical initial Git SHA. No publication/reset was performed.
- First focused cloud run `e2e-136bcc3c2299`, Project `prj_01m4ekbxeqexw819rsrspg7eq7`, failed at `workspace.ensure` with transport `ECONNRESET` before App registration (88.59s total). Cleanup verified true/zero failures. No uncertain ensure was repeated.
- Read-only readiness passed; existing bounded telemetry query for the two exact owned Project UUIDs returned no matching sampled events, which is not proof of no work. Fresh independent reproduction `e2e-588dbaceafc8`, Project `prj_01m4ekgqdnef7b0mwjyzvcsmn3`, passed ordinary UI signup, no privileged/verified-user claims, logout, keyboard signin, session/cookie/origin/Notes proof and verified cleanup (110.30s total). This is partial hosted proof, not full lifecycle acceptance.
- The first unfiltered auth file was started at this checkpoint; its failed result and the final successful rerun are recorded below.
- Docs impact: updated testing workflow, App debugging identity path and developer instructions; preserved managed history hash `ba904be593dbfa33c7a33ea6486175e6f74b4fc7`. Removed temporary read-only observation script; private bounded run logs were retained during validation and removed after final evidence/cleanup. No screenshots, HAR, traces, auth overrides or product debug instrumentation.

First full-file candidate: independent scenario `e2e-fbc802b2d526` / Project
`prj_01m4ekmpj1eqya1tamrfzx0y4a` passed (112.529s). Lifecycle
`e2e-ff9964ece2c1` / Project `prj_01m4ekr323f8aamfa6fvsqge02` passed
both Working users/owned Notes, exact source and populated D1 physical recovery,
independent Live registration, secret metadata, and two Live releases with the
same D1/session/user/Notes. It then failed before any signout request: a
30-second locator click could not find `Sign out` in an old second-user tab
after source edits/restart. The full file **failed**, 1 passed / 1 failed,
535.55s; both cleanup receipts verified true/zero failures. Retired route
probes were not reached. No timeout was increased or auth source changed.

Read-only exact ownership capture before cleanup: first release
`01a11d3d-c487-7905-b5d0-e96519b670cc`, checkpoint
`01a11d3d-c12e-7a57-8cf4-7e44a1b900c9`, source
`26409f92603be24c6c8ec13f08a90a7d60d3448e`; second release
`01a11d3f-8211-70a8-8b84-f3ac53395b7f`, checkpoint
`01a11d3f-7e85-7677-94db-b9308958febd`, source
`29171dea7bab41dd550b8b4196ef364a9e08b943`. Second was building at that
read-only capture; subsequent actual health/header, session and Notes checks
proved it succeeded before the policy fixture failure.

Focused correction: the disposable closed-policy fixture now uses a fresh
context with only the preview cookie, navigates after actual readiness, rejects
new signup, then proves an existing user's real login and owned Notes. It no
longer assumes an old browser tab retained its session UI across compute
restart. The independently selectable login scenario invokes this same proof
before another full lifecycle run. Failed/uncertain policy operations discard
the disposable Project through owned cleanup rather than speculative source
restoration. An unresolved cleanup blocks subsequent scenarios from starting
new fixtures. No persisted/shared user sessions or signup bypass was introduced.

Focused corrected-policy proof passed: `e2e-b1c0d7dcef25`, Project
`prj_01m4em7j85e6d9anf9k3vd47ww`, 124.92s total, one selected test passed /
one lifecycle unselected. Normal signup/signin/logout plus source-false direct
API/UI denial and existing-user login/Note preservation passed in a fresh
preview-only context; cleanup verified true/zero failures. Final candidate also
checks cookie-free preview health rejection, uses GET for retired internal
status, and emits bounded source/checkpoint/release/D1 identities in its existing
private acceptance receipt before cleanup. Fresh full gates are now required
for this final effective candidate; previous successful local evidence is not
labelled the final gate.

## Final acceptance evidence — 2026-10-08

**Complete.** Final harness blob `bea6e7c7c29beeef74102c5f5e52c51829ff846f`
passed the fresh deterministic gate and the entire unfiltered auth cloud file.
No product/runtime source or deployment publication changed during this task.

- Final `corepack pnpm check --force`: **27/27 tasks, zero cached, 1,776 tests**, 3m12.053s; live-D1 and static completion gates passed. The earlier candidate's gate is retained above as earlier evidence, not substituted for this run. Final tooling typecheck and docs checks passed before cloud acceptance.
- Final `corepack pnpm test:cloud tests/cloud/app-authentication.cloud.test.ts --silent=false --reporter=verbose`: **2/2 passed, no filter**, 506.03s total. Independent scenario `e2e-fbc1a69f3b8d`, Project `prj_01m4emdnhvega94bs0c29ywjqe`: 119.329s. Lifecycle `e2e-3d7fbe30a37e`, Project `prj_01m4emh909eb08dch9he0a0b4h`: 385.505s. Both cleanup receipts verified true/zero failures.
- Working: private ingress rejected cookie-free health with 404; capability-authorized public health and unauthenticated Notes 401; ordinary UI signup with no role/Project ownership/verified-email claim; keyboard signin, logout, session and host-only Secure/HttpOnly/Lax App cookie proof; foreign-origin rejection and redirect confinement. Two clean contexts proved distinct user IDs, both private Notes and server rejection of forged ownership.
- Recovery: exact populated source/D1 checkpoint, actual physical Sandbox replacement, same Git SHA/source policy, both user identities and both private Notes survived. Snapshot/schema portability regressions remain in their existing workerd/native/D1 owners. No uncertainty was replayed.
- Live: first exact candidate healthy, secret-text session binding without exposed value/root, canonical origin, Working credentials rejected and no Working Notes imported. A distinct ordinary Live user registered in a clean context. Second compatible code-only release kept the same Live D1 and existing authenticated session/user/Notes; normal logout/re-login also passed. Actual dispatch health returned the second revision header.
- Policy/retirement: fresh preview-only context proved hidden signup link and direct API denial under disposable source-false policy, with existing-user signin and owned Note retained; source restored only after successful proof. Dashboard and canonical Platform status/create/reset paths for both targets returned 404 without cookies, redirects or credential reflection; Platform returned `request.not_found` / `never`. Working/Live internal first-user, GET status and reset routes returned 404. Human Account/Security and Database Settings remained usable. Browser storage, bounded console capture and bounded workspace logs contained no test passwords.

Exact final identities (private acceptance receipts, all resources subsequently
removed through exact ownership cleanup):

| Resource | Identity |
| --- | --- |
| Template | `app/1/sha256:505a4a872c162e4e28ab4771f5ce3e8806d6fcf3dbf6d11adc4d16ea5c9e0df0` |
| First deployment | `01a11d4a-87f1-772a-9a46-b6c7ae04b254` |
| First checkpoint | `01a11d4a-83a1-794c-989f-d55b590c1a91` |
| First source SHA | `26409f92603be24c6c8ec13f08a90a7d60d3448e` |
| Second deployment | `01a11d4c-82f8-745d-a99f-78a03ad4e875` |
| Second checkpoint | `01a11d4c-7e91-73af-8082-8f95eb7d32ac` |
| Second source SHA | `e99c89fb69db9e27aed4c508a68f28a943de04d7` |
| Shared Live D1 | `bace7c24-c6ab-4076-8906-021001c23b4e` |

**Cleanup:** browsers/contexts/MCP connections closed; exact Projects, Sandboxes,
production routes, both immutable candidates, owned Live D1, source/build/snapshot
objects and SQL ownership removed through existing helpers. Lifecycle cleanup
also reported two removed snapshot objects. All admitted releases settled before
teardown. No cleanup was waived and no owner remained uncertain.

**Docs impact:** updated `docs/testing.md`, `docs/debugging.md` and
`docs/local-development.md` for the current test workflow; current parent/queue
statuses now follow App-owned auth. Managed history remains byte-preserved at
`ba904be593dbfa33c7a33ea6486175e6f74b4fc7`. No architecture/configuration/public
contract change.

**Deviations:** added the independently selectable closed-policy proof to the
login-sized scenario after the old-tab UI failure; retained the complete lifecycle
proof and original clocks. Removed retired privileged-protocol cases with their
feature, preserving their explicit disposition map and negative reachability
proofs. No original feature-exclusive test is relabelled as an ordinary-auth pass.

**Follow-ups intentionally not done:** unrelated MCP fixture SEP-2352 issuer/
discovery-state warnings, full unrelated cloud-suite/performance acceptance,
optional auth capability policy and additional starter recipes remain with their
existing owners. No dashboard account administration, social/email recovery,
role system, root rotation, customer-policy rewrite or broad runtime repair.

**Debug residues:** removed temporary observation/identity scripts and all task
run logs after preserving redacted evidence here. No HAR, screenshot, trace,
credential file, fake response, disabled safeguard or debug override. Normal
ignored runner logs and pre-existing development Worker/image/history retention
remain with their usual owners; no task-owned provider or debug residue unresolved.

Next auth executable: [311 — Database capability recipe standard](311-database-capability-recipe-standard.md).

Final clean-candidate verification after deleting task logs/scripts: focused App
auth/Notes workerd **15/15 passed** (4.46s), Biome and docs checks passed,
`git diff --check` passed. Worktree contains only the eight intentional
harness/documentation/task files; harness and managed-history blob hashes
remain exactly those recorded above.
