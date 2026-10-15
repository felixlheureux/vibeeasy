# Task 341 — Cloud OAuth Fixture and Early Identity Ownership

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [339](339-cloud-e2e-baseline-and-proof-inventory.md)
**Open questions:** none

## Goal

One outcome: every compatible world-backed OAuth setup reuses the world's existing PostgreSQL fixture and records the exact fresh identity before a side effect can fail. Two milestones using existing APIs and an existing good caller; no general identity fixture framework or auth product change. Mechanically updating numerous callers is one boundary, but split independently different ownership models rather than rewriting them together.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Stop condition / non-goals

Stop at this ownership migration. No pooled cloud accounts, skipped browser login, direct user inserts, provider receipt framework, changed application signup/login flow, shared database reset or new test database service.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Post-removal baseline:** [505](505-hosted-preview-removal-plan.md) retires hosted preview before this task. Use 512's explicit assertion mapping and the current retained native/Live/source model. Do not restore deleted helpers/tests to preserve historical counts; all unrelated meaningful proofs and repetitions remain required.
**Recorded admission:** Queued
**Priority context:** P0
**Parent:** [338](338-cloud-e2e-performance-plan.md)
**Dependency context:** [339](339-cloud-e2e-baseline-and-proof-inventory.md)
**Successor:** [342](342-cloud-browser-process-ownership.md).

### Current source and scope

Read parent 338 and current fixture/cleanup rules. Exact starting owners:

```text
tests/cloud/oauth.ts                         # CloudOAuthFlow.create
tests/cloud/oauth-ownership.test.ts          # existing early-ownership regression
tests/cloud/workspace-readiness.cloud.test.ts # known-good world.postgres + callback caller
tests/cloud/golden.cloud.test.ts             # observed older two-argument call
tests/cloud/workspace-cold-ensure.cloud.test.ts # observed older two-argument call
tests/cloud/fixtures.ts                      # CloudAcceptanceWorld ownership/dispose
tests/cloud/providers/postgres.ts            # actual cleanup/close semantics
```

The `6a4284c` review finds 30 source-visible cloud call sites: golden and cold-ensure are the only two-argument calls; the rest already pass a fixture and early identity callback. These are static counts, not executed calls or a frozen total. Use Task 339's complete caller list, including helpers and local consumers; preserve correctly owned secondary/foreign worlds rather than mechanically rewriting them. Expected change is compatible cloud call sites and ownership tests. `create` already accepts `postgres?` and `recordOwnedIdentity?`; preserve that supported mechanism rather than create another same-purpose wrapper. Change its signature only if an actual gap cannot be resolved by using the existing API.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Engineering-quality gate

**A/B:** `CloudAcceptanceWorld.postgres` → `CloudOAuthFlow.create(authUrl, runId, world.postgres, callback)` → admission/signup/DCR → real SDK authorization is the intended path. Copy the semantics of the existing readiness caller, not a second PostgreSQL/auth implementation.

**C:** generate a fresh identity for every original scenario/world/repetition. Record `world.userEmail` before `admitEmail`, signup or DCR can fail; register workspace/Project IDs as soon as actual authoritative observations establish them. `create` must not close borrowed `world.postgres`; world disposal remains its single lifetime owner. Standalone callers that intentionally own a fixture retain their own close obligations.

**D:** storing an owned generated email in the private world is cleanup metadata, not a password/token log. Do not emit identity credentials or auth callback URLs. Cleanup must distinguish identities/worlds and never delete by broad prefix, shared account or unproven ID. Do not bypass real Better Auth signup or consent.

**E:** PostgreSQL fixture reuse here is repository-owned lifetime behavior, not an assumption that SQL operations become idempotent. Check actual cleanup by email/partial workspace and client `$client.end` semantics. If a lost signup response may have committed, use the established owned identity to inspect/clean; never repeat signup automatically. No dependency/provider change is required for the normal caller fix.

**F:** no quota, connection pool, password hashing, session expiry, deadline or retry changes. Test-only markers and unique emails reuse current generation. No new environment variable.

**G:** early metadata registration → injected failure before/after signup at fixture seam; borrowed lifetime → close-count/order proof; actual auth product → unchanged deployed signup/consent/token journey; cleanup → real PostgreSQL fixture negative proof where SQL semantics matter. No Form/UI/schema changes.

### Locked behavior

Use the existing pattern, with actual names/types verified:

```ts
const oauth = await CloudOAuthFlow.create(
  config.authUrl,
  runId,
  world.postgres,
  (email) => { world.userEmail = email; },
);
```

Retain all subsequent real OAuth and MCP calls. Do not replace them with `CloudMcpClient.connect` and a cached token. Later `identity()` can provide the same email but cannot be the first ownership registration. Do not share a human account/Project across the three fresh worlds in cold-ensure. Multiple fresh identities inside retained native-browser/Live/download tests after 512's assertion mapping keep their own owner and PostgreSQL cleanup; never overwrite one world's sole userEmail field with another identity to force reuse.

Distinguish a separate PostgresFixture instance from a database server/container: avoid claiming a container-start reduction without measuring it. This task reduces redundant fixture/client lifecycle and the verified early-identity gap; no promise of a particular runtime saving.

## Behavior and acceptance

- [ ] AC1: all compatible world-backed call sites use their existing fixture and early identity callback;
- [ ] AC2: exact fresh identity is owned before side effects and borrowed postgres is never prematurely/doubly closed;
- [ ] AC3: partial signup/registration/authorization failures retain actionable cleanup metadata without blind retries;
- [ ] AC4: real exact-identity SQL cleanup preserves foreign fixtures and original error reporting;
- [ ] AC5: no auth step, fresh Project, assertion or reset repetition is removed;
- [ ] AC6: focused deterministic/DB and named hosted evidence is reported accurately, including actual fixture-lifecycle counts.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure/recovery cases

Admission fails before user exists → owned email retained, harmless exact cleanup, borrowed handle still valid. Signup may commit before response loss → no retry; owned email lets existing cleanup inspect/delete exact fixture state. DCR/consent fails → same early identity remains available. Another world's rows → unchanged. Cleanup failure → preserved alongside primary failure, not logged as a pass. An unreturned MCP transport leak or unknown DCR receipt is not fixed by guessing its identity; route it separately if present.

## Implementation plan

### Milestone 1 — Enumerate and migrate compatible callers

Inventory each `CloudOAuthFlow.create` invocation with its fixture owner and failure cleanup. Update world-backed older calls to pass the already-owned fixture and early email callback. Preserve optional standalone support needed by real callers; no blanket required argument that breaks independent fixture entry points. Do not move Project/workspace business assertions into global setup or change repeat counts.

Inspect existing `world.dispose` and `PostgresFixture.cleanup` behavior for the generated email when signup/workspace creation is partial. If an unrelated provider receipt/DCR/client cleanup leak is discovered, retain evidence and create a narrow follow-up rather than fold all OAuth failure cleanup into this caller migration.

**Validate:** the existing readiness caller is not regressed; every migrated caller has exactly one PostgreSQL lifetime owner and early cleanup identity.

### Milestone 2 — Partial setup and real ownership evidence

Extend `oauth-ownership.test.ts` using its existing narrow `admitEmail`/fetch seams. Assert the generated email is registered before admission, signup and DCR; borrowed postgres is not closed by `create`; standalone fixture closure still occurs where applicable. Test admission failure, lost/failed signup response, registration failure and later authorization failure in a world-backed caller. These tests prove harness control flow, not real signup/SQL semantics.

Reuse or extend the existing real-PostgreSQL cleanup test owner (`apps/platform/tests/integration/cloud-fixture-cleanup.integration.test.ts`) only where partial identity deletion/ownership is not already established. Preserve FK order and foreign fixture rows. No broad database reset or fake Drizzle behavior. Keep real authorizing browser journey in focused hosted golden/cold proof after migration and count fixture constructions/connections and early cleanup outcomes.

## Removal and documentation

### Documentation and acceptance

Record complete migrated/retained caller table, lifetime/partial-failure proof and observed fixture count/timings here. Update cloud helper usage guidance only when the implemented contract changes; no historic acceptance rewrite.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder

```bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/cloud/oauth-ownership.test.ts tests/cloud/fixtures.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/cloud-fixture-cleanup.integration.test.ts
corepack pnpm check:architecture
corepack pnpm check
# Explicit hosted checks after target preflight:
corepack pnpm test:cloud tests/cloud/golden.cloud.test.ts
corepack pnpm test:cloud tests/cloud/workspace-cold-ensure.cloud.test.ts
```

Use fresh deterministic execution after local caching exists. Hosted tests are still uncached, with all original loops. Do not manufacture a hosted signup failure by changing the shared deployment; use the controlled local fixture seam and existing disposable ownership proof. Task 345 owns the complete cloud run.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`341-cloud-oauth-fixture-ownership`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary
