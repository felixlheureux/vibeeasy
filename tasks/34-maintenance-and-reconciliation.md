# Task 34 — Maintenance, Resource Cleanup, and Reconciliation

**Priority: P0 — required before closed-beta external usage**

## Goal

Add a conservative maintenance subsystem that keeps provider state converged with durable VibeEasy state and prevents abandoned beta resources from accumulating indefinitely.

This is **not** a generic cloud-resource controller. It is a focused PostgreSQL-backed reconciler for resources VibeEasy already owns.

Follow `docs/code-architecture.md`: provider reconciliation stays behind narrow owner-specific adapters, and cancellation/unknown outcomes converge from observed provider truth rather than request intent.

## Product invariant

> Never delete a provider resource unless VibeEasy ownership is proven.

The maintenance subsystem must distinguish:

```text
cleanup
= a known VibeEasy resource is intentionally eligible to disappear

reconciliation
= durable VibeEasy state and provider-observed state disagree
```

Unknown/orphan candidates are quarantined first; they are not immediately deleted.

## 1. Resource inventory

Use the durable provider-resource representation introduced by Task 31 or extend it narrowly so the beta-critical resource classes can be tracked consistently.

At minimum account for:

```text
managed GitHub repository
physical development Sandbox/container where provider identity is trackable/useful
Browser Run session
Task 36 development DB snapshot objects/metadata
production D1 database
production user Worker/deployment identity where needed
build Sandbox / deployment-scoped ephemeral compute
```

Do not force every native Workflow/DO internal object into the table if the native lifecycle already owns it and VibeEasy has no business reason to track it.

Useful fields may include:

```text
app_id nullable where appropriate
provider
kind
provider_resource_id/name
lifecycle: persistent | ephemeral
state
created_at
last_used_at
delete_after
first_orphan_seen_at nullable
```

Task 36 snapshot metadata may remain in a focused checkpoint/snapshot table rather than being forced into one universal resource table. Maintenance may still consume it through a narrow owner-specific interface.

Keep the model explicit rather than generic JSON resource blobs.

## 2. Ownership markers

For every resource type this task may delete, define how ownership is proven.

Preferred evidence:

```text
persisted exact provider ID/key
AND provider account/namespace/bucket controlled by VibeEasy
AND deterministic/tagged VibeEasy ownership metadata where supported
```

A matching name prefix alone is insufficient for destructive deletion.

Document provider-specific proof rules in code near the adapter/policy.

## 3. Maintenance Workflow

Run maintenance on a scheduled Cloudflare Workflow / Cron-triggered durable Workflow inside `apps/platform`.

Do not add a maintenance microservice.

Use small bounded batches, for example:

```text
find <= N candidates
→ process each idempotently
→ persist result
→ next run continues
```

Avoid one giant provider inventory scan on every hourly run.

A less frequent provider inventory/reconciliation sweep may be scheduled separately from frequent known-resource cleanup.

## 4. Ephemeral cleanup policies

Encode lifecycle policy in one module/table/config rather than scattered timers.

Initial beta policies should cover:

### Browser sessions

```text
inactive beyond configured short TTL
→ close provider session
→ mark local session closed/deleted
```

### Build Sandboxes

```text
deployment finished/failed
→ normal path attempts destroy

orphaned/abandoned build compute older than fallback TTL
AND no live deployment owns it
→ destroy
```

### Development Sandbox compute

Physical compute is disposable. Task 36 checkpointing makes supported source + local development DB state recoverable at explicit durability points.

Choose a conservative idle policy that respects Cloudflare sleep behavior and beta UX. The maintenance job may destroy long-idle physical compute after a configured threshold, but must not delete the logical app/source/checkpoint state.

If dirty-state detection is reliable, preserve a longer grace period for dirty work. Do **not** silently auto-checkpoint as a cleanup mechanism.

Destroying long-idle development compute must not destroy the latest ready Task 36 DB snapshot.

### Development DB snapshots

Task 36 snapshot objects are durable customer development state, not generic disposable temp files.

Cleanup rules must distinguish:

```text
ready snapshot referenced by latest/recent durable checkpoint
→ retain according to bounded policy

superseded old snapshot beyond retention window
→ eligible for cleanup after a newer ready snapshot is proven

upload/temp object with no committed metadata beyond orphan TTL
→ reconcile/quarantine/delete when ownership is proven

metadata says ready but object missing/corrupt
→ report/reconcile; do not silently reset user data

object exists with no matching metadata
→ quarantine as orphan before deletion
```

Never delete the only known-good ready snapshot while replacement is still writing/unknown.

Task 30 owns the configured retention/size/time bounds; this task executes the cleanup/reconciliation policy.

## 5. Archived/deleted app lifecycle

Task 25 logical archive must not immediately destroy persistent provider resources.

If permanent deletion/tombstoning is supported, model it as:

```text
logical unavailable/tombstoned
→ purge_after grace period
→ maintenance workflow performs destructive provider cleanup
→ verify each deletion
→ mark purged
```

Choose a conservative beta grace period.

GitHub source, Task 36 development DB snapshots, and production D1 data are high-value persistent resources. Their deletion requires stronger proof and may intentionally use a longer grace period than production Worker/ephemeral compute.

If GitHub App permissions required for deletion are not intentionally granted for beta, leave repository purge manual/retained rather than broadening privileges casually.

## 6. Reconciliation

Support the important discrepancy classes:

### DB says ready, provider missing

```text
mark error/missing
emit reportable maintenance event
allow owning domain to recreate only if semantics are safe
```

Do not blindly recreate persistent data resources such as production D1 when that would lose data.

For Task 36 snapshot metadata, a missing/corrupt referenced snapshot is a development-state integrity problem. Do not silently replace it with an empty DB while claiming recovery succeeded.

### DB says deleting/deleted, provider remains

```text
retry deletion if ownership proven
```

### Provider operation had unknown outcome

Resolve deployment activation ambiguity from Task 32, including cancellation races, and snapshot upload/delete ambiguity from Task 36:

```text
inspect actual provider state
→ reconcile to observed truth
→ never guess from the local request/status alone
```

For deployment cancellation specifically:

```text
cancel_requested + provider never started/was safely stopped
→ may converge to cancelled

cancel_requested + provider activation/upload may have completed
→ inspect provider state
→ succeed/fail/reconcile according to observed truth
→ never fabricate rollback/non-execution
```

If a cancellation request races with successful activation, the final deployment/app pointer must reflect actual verified activation semantics rather than the cancellation request timestamp.

### Provider resource discovered without DB record

```text
prove VibeEasy ownership
→ record orphan candidate + first_seen_at
→ quarantine
→ require repeated observation/grace period before deletion
```

Do not immediately adopt or delete unknown resources.

## 7. Provider adapters

Keep reconciliation operations behind narrow domain/provider adapters.

Do not make maintenance reach through private implementation details of `HeadlessIdeService` or `DeploymentService`.

Reuse authoritative provider helpers where doing so does not invert domain ownership.

Do not build a universal cloud API.

Task 40 architecture import/boundary tests must continue to pass; maintenance does not get a special provider-escape hatch.

## 8. Idempotency/retries

Every maintenance step must be safe under Workflow retry.

Provider delete operations should treat already-missing resources as success when ownership/identity had already been established.

Do not keep DB transactions open across provider calls.

Persist enough state to resume after:

```text
provider success + DB update failure
provider timeout
Workflow retry
partial multi-resource app purge
snapshot upload/delete partial outcome
deployment cancellation/provider race
```

## 9. Observability

Emit structured low-cardinality events/metrics:

```text
maintenance.run_started/completed
resources_scanned
resources_deleted
resources_failed
orphan_candidates_detected
reconciliation_repairs
reconciliation_unresolved
dev_snapshot_cleanup/reconciliation counts
deployment_cancellation_reconciliation counts
```

Include safe app/resource kind IDs where useful, but never credentials/customer source/log bodies/database snapshot contents.

Repeated maintenance/reconciliation failures are reportable platform defects and feed Task 16 alerting.

## 10. Operator visibility

Do not build a giant maintenance dashboard.

Provide enough internal query/log/runbook information so the maintainer can answer:

```text
what did maintenance delete?
why?
what resources are stuck?
which orphans are quarantined?
which deployment activation/cancellation is awaiting reconciliation?
which development DB snapshots are missing/stuck/orphaned?
```

The control panel may show a user-friendly `Needs attention` state for affected apps without exposing provider internals.

## 11. Tests

PostgreSQL integration tests:

- cleanup candidate selection respects lifecycle/TTL/state;
- ownership proof is required before deletion transition;
- retries are idempotent;
- partial purge resumes safely;
- unknown/orphan resource is quarantined before deletion;
- DB-ready/provider-missing production DB never silently recreates data;
- referenced Task 36 snapshot missing/corrupt never silently resets development data;
- old snapshot retention never deletes the only known-good ready snapshot;
- orphaned snapshot upload/object is quarantined then cleaned safely;
- uncertain deployment activation reconciliation updates deployment/app pointer only from observed provider truth;
- cancellation-requested deployment is not marked cancelled when provider evidence shows work/activation completed;
- cancellation/activation race converges to actual provider truth and preserves correct active deployment pointer.

Provider contract tests:

- close disposable Browser Run fixture;
- destroy disposable build/dev Sandbox fixture;
- inspect/delete disposable Workers for Platforms fixture;
- inspect/delete disposable production D1 fixture;
- inspect/delete disposable Task 36 object-storage snapshot fixture;
- inspect a Task 32 cancellation/activation race fixture where provider APIs allow deterministic testing;
- GitHub deletion only if beta permissions/policy intentionally support it.

Do not run destructive provider tests against non-fixture resources.

## Documentation impact

Update:

- `docs/architecture.md` for desired-state reconciliation, ownership proof, Task 36 snapshot lifecycle, cancellation reconciliation, and resource boundaries;
- `docs/code-architecture.md` only if implementation changes durable-operation/provider-boundary rules;
- `docs/platform-infrastructure.md` for scheduled Workflow/object-storage ownership;
- `docs/local-development.md` for maintenance/provider test config;
- a small operator runbook location if needed, without creating implementation-status duplication.

## Verification

Run focused maintenance integration tests plus:

```bash
corepack pnpm --filter @vibeeasy/platform types
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Run provider cleanup/reconciliation fixtures in the designated development account and report exactly what was exercised.

## Acceptance criteria

- scheduled bounded maintenance runs durably;
- abandoned browser/build/dev compute is cleaned according to explicit policies;
- Task 36 development DB snapshots have bounded retention/orphan cleanup without deleting the only known-good checkpoint state;
- missing/corrupt referenced development snapshot is surfaced rather than silently reset;
- archive/delete does not synchronously destroy persistent resources;
- persistent purge uses grace periods and ownership proof;
- orphan candidates are quarantined before any destructive action;
- uncertain deployment activation, cancellation races, and snapshot operations can be reconciled from provider truth;
- cancel requested never becomes fabricated rollback/non-execution;
- provider-success/local-failure retries converge safely;
- no generic cloud-controller framework is introduced;
- real provider cleanup fixtures pass.

## Non-goals

- No Kubernetes-style controller framework.
- No perfect cost optimizer.
- No automatic recovery of lost persistent production D1 data.
- No silent auto-checkpoint.
- No aggressive GitHub repo deletion unless permissions/policy are intentionally approved.
- No general infrastructure dashboard.
- No generic long-running-operation state machine across unrelated domains.
