# Task 310 — App-Owned Authentication Working/Live Acceptance

**Type:** Integrated acceptance; only a bounded adaptation of the existing auth harness is included. Product/runtime defects route to the smallest owning follow-up.
**Status:** Blocked on Tasks 347–350 under [346 — App-owned authentication simplification](346-app-owned-authentication-simplification-plan.md). The former dashboard-managed account acceptance is superseded by explicit human direction on 2026-10-08, not declared passed.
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

Confirm Task 350's new default version/source hash, deployed revisions, migrations, ordinary auth-root/bindings and reconciled pending operations. Missing or mixed prerequisites block this acceptance; do not deploy/reset silently from this test.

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
