# Task 343 — Cloud Diagnostic Cancellation and Settlement Before Cleanup

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [342](342-cloud-browser-process-ownership.md), [339](339-cloud-e2e-baseline-and-proof-inventory.md)
**Open questions:** none

## Goal

One outcome: bounded diagnostic work, its timers and late continuations cannot outlive the local resources they use. Three milestones within existing diagnostic/MCP-read/provider-read fixture seams. No new telemetry framework, generic cancellation engine, parallel cleanup or changes to public product execution semantics. If the pinned MCP stack cannot supply bounded cancellation without a separate transport redesign, stop and split that prerequisite instead of pretending a raced promise was cancelled.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope and implementation choices

Expected: diagnostics in `fixtures.ts`, narrow optional read-request cancellation/timeout support in the existing CloudMcpClient helper and Cloudflare diagnostic-instance reads, plus focused tests. Do not globally shorten every tool request or use a diagnostic option on mutating `workspace.exec/checkpoint` calls. Reuse the canonical MCP client types and Cloudflare bounded pagination. Choose a small typed diagnostic context or AbortSignal + deadline pair; do not build a general lifecycle library.

Inventory default capture, any custom hooks and direct/manual failure diagnostics separately. The reviewed source currently has one default capture hook, plus independent `role-diagnostics.ts` and release-specific error/cleanup paths. A change to default world disposal does not prove those paths settled. If current custom read-only hooks cannot be safely cancelled, adapt the few known hook owners to consume the scope. Any unrelated leak, byte-bound/redaction defect or arbitrary raw-env issue found during inspection gets a separate scoped follow-up unless needed to keep newly changed diagnostic output safe. Do not opportunistically rewrite the whole fixture.

### Stop condition / non-goals

Stop at bounded diagnostic lifecycle. No broader timeouts, suppressed diagnostics, parallel deletion, product cancellation redesign, new generic telemetry layer, cloud cache or shared resource reset.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Post-removal baseline:** [505](505-hosted-preview-removal-plan.md) retires hosted preview before this task. Use 512's explicit assertion mapping and the current retained native/Live/source model. Do not restore deleted helpers/tests to preserve historical counts; all unrelated meaningful proofs and repetitions remain required.
**Recorded admission:** Queued
**Priority context:** P0 — failure-path correctness as well as wasted-work reduction.
**Parent:** [338](338-cloud-e2e-performance-plan.md)
**Dependency context:** [339](339-cloud-e2e-baseline-and-proof-inventory.md); re-read Task 342's world disposal changes if already merged.
**Successor:** [344](344-cloud-focused-selection-and-complete-suite.md).

### Current authoritative path and exact clocks

Read parent 338, current timeout/failure rules and:

```text
tests/cloud/fixtures.ts
  captureFailureDiagnostics
  CloudAcceptanceWorld.captureDiagnostics
  cleanupCloudResources
  CloudAcceptanceWorld.dispose
  CloudResourceOwnership captureDiagnostics hook
 tests/cloud/fixtures.test.ts
 tests/cloud/mcp.ts                       # CloudMcpClient.callTool/callToolResult/close
 tests/cloud/providers/cloudflare.ts       # inspectDiagnostics -> instances -> actual fetch
```

Paths above are under the repository root; whitespace is formatting only. May change narrow associated provider/helper tests. Inspect custom diagnostic-hook consumers and `tests/cloud/role-diagnostics.ts` before signature changes. Do not change write/reset/release provider paths for a read-only diagnostic deadline. `role-diagnostics.ts` currently issues `workspace.exec`; that is not a cancellable observation-only API and can prepare compute. Do not add it to the bounded read scope or apply diagnostic timeouts to it. Preserve existing admission/unknown-outcome semantics; route any separate exec-diagnostic policy defect to its own owner.

Source review at `6a4284c` confirms the original nested races remain; current owners are:

```text
outer captureDiagnostics race: 4,000 ms
individual Cloudflare/status/logs race: 3,000 ms each, potentially sequential
Cloudflare instances fetch: AbortSignal.timeout(15,000)
MCP callToolResult timeout: canonical defaultOperationTimeoutMs + existing 30,000 ms margin
historical cleanup included browser/dashboardPreview; after 512 inspect surviving runner contexts -> client -> cloudflare -> postgres rows -> postgres close
release-acceptance/custom cleanup: inspect actual per-owner order and conditional metadata retention
```

The same read path has concrete contract drift at this revision: it reads top-level `status.status` and `logs.logs`, while `WorkspaceStateSchema` nests workspace status and `WorkspaceLogsResultSchema` returns `stdout`, `stderr`, `truncated` and `status`; the logs input has no `limit` field. Reconcile these exact projections while changing collection, using existing contracts rather than a parallel result shape. Preserve bounded/redacted output and explicitly distinguish no process, empty logs, failed observation and timeout. A cancellation test with a stale fake payload is insufficient.

These are not measured failure durations. Outer timeout can return while lower work continues; bare race timers are not cleared on fast success. Record the actual expired clock and first blocked phase before implementation. No global timeout increase is an option.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Engineering-quality gate

**A/B:** keep existing diagnostic collection/format/redaction and dependency-safe cleanup. Reconcile error evidence accepted through 442–448; retain useful nonsecret cause/phase/correlation plus targeted secret masking. Preserve diagnostics that completed before cancellation; a timed-out stage cannot become an empty success or erase the primary error. Thread one owned diagnostic deadline/cancellation scope into the actual read requests; no separate authorization/client implementation for diagnostics. Ordinary product test mutations retain existing request budgets and inspect-first behavior.

**C — State/races:** cancelling a local wait is not proof the remote server stopped work, nor rollback. Diagnostics are observation-only. Abort pending local I/O where supported, check cancellation before every subsequent stage/page, and join the started local continuations before closing resources they can access. Prevent late results from mutating/emitting a report after it is finalized. If a dependency ignores cancellation, it must remain owned until safely bounded settlement or explicit failure; do not await an unbounded promise or silently proceed as though it ended.

**D — Trust:** preserve primary error, safe correlation IDs, bounded/redacted diagnostics and cleanup outcomes. New timeout/error messages cannot expose auth URLs, tokens, body text or provider credentials. No error-swallowing that converts unavailable diagnostic evidence into successful product state. Advisory provider status remains observation, never authorization/synchronization truth.

**E — External facts:** verify pinned MCP client RequestOptions/transport cancellation support and Node 24 fetch abort semantics; inspect actual signal propagation to body consumption and provider pagination. Official reference https://nodejs.org/api/globals.html#class-abortcontroller is current background, not proof for a later Node API on this pin. Browser/process close from Task 342 and SDK close behavior must be reconciled with final ownership. Do not infer cancellation from an option name without exercising delayed actual local transport.

**F — Constants:** preserve the existing outer diagnostic budget unless separately justified by the repository's timeout-investigation policy. Derive child remaining time from the same deadline capped by existing limits; do not add 3+3+3 seconds after an expired 4-second parent. Keep timer handles explicitly cleared in finally, event listeners removed, and test-only policy in the fixture owner. No product env/config switch.

**G — Owner/proof:** diagnostic deadline -> actual read abort/late-stage fence; local request lifetime -> deferred fixture/local HTTP endpoint evidence; report privacy -> synthetic secrets absent; cleanup dependency -> retained ordered hooks; primary failure -> same object/aggregate retained. No public API/Form/production Workflow changes.

### Locked behavioral contract

- Capture available first-failure evidence before destructive teardown. Missing or timed-out observations are explicitly labelled unavailable/timed out, not fabricated empty success.
- On a normal successful test, do not add extra cloud diagnostic polling. On failure, perform only bounded observation reads; do not wake cold compute or call mutation tools just to diagnose.
- Cleanup preserves each owner's actual dependency order and attempts independent safe stages. Retain dashboard logout/APIRequestContext disposal only for actual surviving consumers; DashboardPreview itself is removed by 512. `release-acceptance.ts` and manual release/process-lifecycle cleanup can retain MCP for release reconciliation and retain SQL ownership after uncertain provider cleanup; do not replace those paths with one generic order or delete their records unconditionally. Do not run provider deletion and SQL metadata deletion in `Promise.all`. If an existing path cannot meet this invariant, record a narrow blocker/follow-up rather than silently accepting lost cleanup authority.
- A successfully cancelled read's local promise must settle; report construction cannot be touched later. Timers must not keep the process alive or fire during another test.
- Distinguish primary test failure, diagnostic collection failure and cleanup failure. A clean diagnostic phase cannot erase the original failed test. Cleanup failure alongside the primary stays an AggregateError or the existing safe equivalent.
- Repeated dispose while a first disposal is settling must join the same work; a boolean `disposed` alone cannot imply cleanup finished. Coordinate with Task 342 rather than install two teardown authorities.
- Do not make receipt-owned remote delete operations retry automatically. If target/resource ownership is uncertain, preserve inspect-first evidence.

## Behavior and acceptance

- [ ] AC1: exact clock/blocked phase and actual lower cancellation capabilities established;
- [ ] AC2: owned timers/listeners clear on all exits and no diagnostic stage starts after cancellation;
- [ ] AC3: actual local transport settles before its dependencies close; no late report mutation;
- [ ] AC4: first-failure/partial evidence, secret suppression and primary-plus-cleanup failure reporting remain;
- [ ] AC5: cleanup order/owned resources and repeated-dispose settlement are correct, without blind delete retries;
- [ ] AC6: deterministic/local-transport/fresh full gate plus accurately scoped hosted evidence recorded.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Required failures and outcomes

Fast success -> timers cleared; report precedes cleanup. Parent expires while one read is in-flight -> local abort/settlement, partial report, no next read. Delayed noncooperative fake -> failure exposing unfulfilled cancellation contract, not clean teardown green. Body parsing rejects -> redacted stage failure and cleanup. Parent/caller cancellation plus timer -> one settlement, no double-close. Diagnostic exception -> primary survives. Provider cleanup fails -> independent local closes continue and failure is aggregated; ownership rows/receipts required for unresolved remote cleanup remain. Never interpret 'attempt all stages' as authority to delete reconciliation metadata. Closed MCP/browser -> no diagnostic continuation calls it.

## Implementation plan

### Milestone 1 — Reproduce and specify lifetime before patching

Add deterministic tests with deferred operations and fake timers at the narrow owned hook boundary. Establish the current outer-timeout/late-continuation case and fast-success residual timer case without waiting real seconds. Inventory every hook and lower read it starts. Trace which parameters are actually accepted by the pinned SDK/fetch. Specify one lifecycle: start -> collect -> cancel if deadline/failure -> settle started local work -> freeze/report -> ordered cleanup.

**Gate:** no test that merely sees the outer promise reject is sufficient cancellation evidence.

### Milestone 2 — Propagate cancellation to actual diagnostic reads

Implement the smallest deadline owner and thread it through status/log reads and provider inspection/pagination. Use current schema-valid status/log inputs and results; positive fixtures must exercise real nested status and stdout/stderr fields, alongside unavailable/failed observations. Check the remaining budget before each stage; suppress new reads once expired. Clear owned timers/listeners on success, failure and cancellation. Keep partial completed evidence and a safe classification for missing stages. Join started operations before their client/provider is closed and prevent late report mutation.

If a real underlying read cannot settle within its bounded cancellation contract, fail the fixture with explicit unresolved lifetime evidence and keep ownership available; do not hide it by discarding a promise. A new general transport cancellation capability beyond existing pins requires a separate task.

**Gate:** deferred tests prove no late stage starts, no post-close dependency access, no lingering owned timers and unchanged primary failure.

### Milestone 3 — Actual transport and failure cleanup proof

Use a disposable local HTTP server that holds a response until an observable barrier, then exercise the actual helper's fetch/SDK cancellation mechanism. Verify disconnect/body-read settlement and no subsequent request after deadline; do not claim a stub that honours abort proves the installed SDK does. Fake only the upstream hosted data at the owned local boundary, not the cancellation implementation itself.

Extend existing `fixtures.test.ts` cases for diagnostics-before-cleanup, dashboard API-context closure, one stage failing while later independent safe cleanup proceeds, and primary-plus-cleanup AggregateError. Reuse release-acceptance tests for any affected conditional cleanup ordering; explicitly prove no database/client closure precedes a continuation still using it and no unresolved receipt is discarded. Run a focused disposable cloud failure-path probe through the existing test target or reuse a same-revision recorded failure when it exercises this actual path. Do not create a production outage for evidence; a controlled test-body throw after owned setup is sufficient for diagnostics/teardown. Record request/timer/cleanup counts and failure-path latency separately from successful suite timing.

## Removal and documentation

### Documentation / acceptance

Document deadline/lifetime and cleanup sequencing only once in the cloud fixture guidance and record old/new failure-path measurements here. Do not change product retry/timeout docs to justify a fixture shortcut.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder

```bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/cloud/fixtures.test.ts tests/cloud/native-target.test.ts tests/cloud/operator-worker.test.ts
corepack pnpm check:architecture
corepack pnpm check
# Run the narrow newly added local transport cancellation test at its declared owner.
# Explicit hosted normal-path regression:
corepack pnpm test:cloud tests/cloud/golden.cloud.test.ts
```

Do not add a heavy cloud loop or browser requirement to ordinary helper tests. Record the separate controlled hosted failure probe and exact owned cleanup; absent cloud prerequisites remain pending. Use fresh deterministic execution if local caching exists. Task 345 owns complete real-cloud proof.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`343-cloud-diagnostic-cancellation-and-settlement`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary
