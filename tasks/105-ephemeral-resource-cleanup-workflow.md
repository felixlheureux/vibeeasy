# Task 105 — Ephemeral Resource Cleanup Workflow

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: run bounded scheduled cleanup for known-owned ephemeral resources using Task-104 positive ownership proof and last-moment lifecycle revalidation.

```text
- scheduled maintenance trigger/Workflow + browser/build/dev-compute cleanup handlers
- <=3 milestones
- one claim/revalidate/destroy/reconcile failure model
- no persistent data purge, snapshot retention, or orphan adoption
```

## Goal

Clean stale Browser Run sessions, abandoned deployment build compute, and long-idle disposable Project development compute in small idempotent batches without racing active work or deleting durable Project source/checkpoint/development-DB snapshot state.

## Why now / dependency

Depends on Task 104 plus the browser/deployment/runtime resource lifecycles. Task 106 owns development-snapshot retention; Tasks 107–109 own persistent/orphan/deployment reconciliation.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/34-maintenance-and-reconciliation.md
tasks/104-maintenance-resource-ownership-foundation.md
tasks/78-beta-quota-policy-foundation.md
tasks/71-browser-session-and-open-close.md
tasks/93-clean-exact-sha-deployment-builder.md
docs/project-vocabulary.md
docs/external-dependency-research.md
current browser session metadata/provider adapter
current deployment build Sandbox ownership metadata
current ProjectCoordinator/WorkspaceOperations/Sandbox destroy path
current scheduled Worker/Workflow conventions
```

## Current provider research — revalidate before implementation

Current provider capabilities relevant to safe cleanup:

```text
Browser Run
- exact session IDs can be inspected with getSession/listSessions and closed by exact ID;
- provider session disappearance is normal after expiry/close and should reconcile local state.

Cloudflare Sandbox
- `destroy()` terminates the current physical container and deletes its files/processes/sessions/connections/ports;
- the logical Project Sandbox ID remains reusable later and may start a fresh physical generation;
- provider/control-plane container status is diagnostic and may lag; do not wait on Wrangler dashboard state as cleanup correctness proof.

Cloudflare Workflows/Cron
- scheduled triggers may overlap/retry; maintenance correctness must come from durable DB claim/lease predicates, not an assumption only one scheduler invocation exists.
```

Authoritative provider docs/source must be rechecked against pinned versions before implementation.

## Locked decisions / invariants

```text
- only Task-104 `known_owned` resources are destructively eligible;
- scheduled runs select bounded local candidate pages; never full-account scans as the normal cleanup algorithm;
- every candidate is claimed/leased durably before provider destruction so overlapping schedulers cannot both drive it independently;
- provider calls happen outside DB transactions;
- immediately before each provider close/destroy, re-read ownership + eligibility + active-use state; a stale candidate query is never sufficient proof;
- already-missing is converged success only after exact known-owned identity was established;
- browser cleanup closes the exact persisted Browser Run session ID;
- build cleanup destroys the exact deployment-owned logical Sandbox/build resource;
- Project development compute cleanup coordinates with the same `ProjectCoordinator`/compute ownership boundary used by normal workspace operations so it cannot destroy compute during an active workspace mutation/ensure/checkpoint;
- destroying development compute intentionally discards uncheckpointed ephemeral files/local DB state according to documented product semantics; maintenance never creates a silent checkpoint first;
- durable Git checkpoint + Task-85/86 development DB snapshot + Project metadata survive compute destruction;
- keepAlive/session/tunnel resources owned by an ephemeral compute resource are explicitly closed/destroyed or allowed to disappear with the parent according to provider contract;
- cleanup outcome is recorded durably and retryable; provider success + local persistence failure reuses the exact same identity;
- diagnostics/correlation are captured before destructive cleanup when a failure is being investigated;
- normal product paths remain responsible for immediate cleanup; maintenance is a conservative backstop.
```

## Implementation decisions still open

```text
- exact Cron vs Workflow composition, provided batch processing is durable/restart-safe;
- exact claim/lease schema if current resource tables do not already provide one;
- exact conservative inactivity thresholds from Task-78 policy;
- exact bounded batch sizes/concurrency per provider;
- exact "active Project workspace" predicate using current ProjectCoordinator/operation state without introducing a second lock system.
```

## Scope

### Expected to change

```text
scheduled maintenance trigger/Workflow composition
bounded candidate query + claim/lease logic
browser/build/Project-development-compute cleanup handlers
narrow provider close/destroy calls
focused concurrency/idempotency/lifecycle tests
```

### May change if required

```text
small maintenance-run/candidate state table or fields
small typed telemetry events/metrics for cleanup outcomes
```

### Do not change in this task

```text
production D1/GitHub/WfP persistent purge
development snapshot retention/deletion
unknown provider orphan discovery/adoption/deletion
deployment activation/cancellation reconciliation
source/checkpoint semantics
```

## External research questions

Before coding verify:

```text
1. Exact Browser Run get/close/already-missing behavior for persisted session IDs.
2. Exact pinned Sandbox destroy semantics and error classes for missing/already-destroyed compute.
3. How current ProjectCoordinator/WorkspaceOperations can prove no active Project mutation before development-compute destruction.
4. Current Cloudflare scheduled/Workflow retry/overlap semantics relevant to maintenance-run claims.
5. Whether any ephemeral provider resource has its own keepAlive/tunnel/session state that must be explicitly closed before parent destruction.
```

# Engineering proof obligations

Prove:

```text
- two overlapping maintenance runs cannot destroy the same candidate concurrently through independent claims;
- candidate selected as stale but reactivated before delete is skipped after last-moment revalidation;
- provider close/destroy occurs outside the DB transaction that claimed the resource;
- provider succeeds then DB result update fails → next run reuses exact persisted provider/logical identity and converges;
- provider timeout/response loss → inspect/repeat exact idempotent close/destroy according to provider contract, never allocate/search by name;
- browser exact session is closed; unrelated sessions remain untouched;
- build cleanup cannot target interactive Project development Sandbox;
- development cleanup cannot race an active ProjectCoordinator mutation and preserves durable checkpoint/snapshot records;
- no auto-checkpoint is executed by maintenance;
- one bad candidate cannot poison/unbound the entire maintenance batch;
- cleanup logs contain IDs/correlation needed for operators but not customer source/output/secrets.
```

## Prohibited shortcuts for this task

```text
- `SELECT stale LIMIT N` followed immediately by delete with no claim/revalidation;
- in-memory mutex as the only protection against overlapping scheduled Workers;
- deleting by name prefix/provider list result rather than exact Task-104 identity;
- destroying Project development Sandbox based only on `updated_at < cutoff` while an operation is active;
- treating Wrangler/Cloudflare dashboard `stopped` as the synchronization condition;
- auto-checkpointing dirty Project workspace to make cleanup "safe";
- scanning all Browser/Sandbox account resources every run instead of local bounded candidates;
- marking deleted before provider call;
- broad catch that treats every provider error as already-missing;
- deleting logical Project/checkpoint/snapshot state together with ephemeral compute.
```

# Implementation playbook

## Milestone 1 — bounded scheduled runner + durable candidate claims

### Deliverable

A scheduled maintenance entry selects a small keyset/limit page of local ephemeral candidates and durably claims each candidate before work.

### Implementation direction

Use a short DB transaction to:

```text
select eligible local candidates
→ atomically claim/lease with expiry/run identity
→ commit
```

Then process provider calls outside the transaction. Lease expiry/retry must recover crashed runs without permitting uncontrolled parallel deletes.

### Validate before continuing

Tests cover overlapping schedulers, expired lease recovery, per-batch limit, candidate failure isolation, and no provider call before durable claim.

## Milestone 2 — exact browser/build cleanup

### Deliverable

Stale Browser Run sessions and abandoned deployment build compute converge to cleaned local/provider state.

### Implementation direction

For every candidate:

```text
reload durable candidate
→ Task-104 exact ownership proof
→ revalidate lifecycle/age/not-active
→ close/destroy exact provider identity
→ reconcile already-missing/unknown outcome
→ persist cleanup result
```

Do not reuse provider listing as the delete identity.

### Validate before continuing

Inject provider-success/local-write-failure, provider timeout, already missing, and resource reactivation.

## Milestone 3 — conservative idle Project-development-compute cleanup

### Deliverable

Long-idle physical Project development compute can be destroyed without losing durable Project/checkpoint/snapshot truth or racing an active Project operation.

### Implementation direction

Before destroy prove:

```text
Project/workspace still exists and is eligible
no active/leased ProjectCoordinator mutation/ensure/checkpoint requiring the compute
idle threshold still holds
Task-104 logical Sandbox ownership is exact
```

Then destroy the exact logical Sandbox current generation through the existing WorkspaceOperations/Sandbox abstraction. Do not wait for laggy control-plane state. Future `workspace.ensure` must be able to create/recover a fresh generation from durable Project state.

### Validate before continuing

Fixture proves checkpointed Project state restores after destruction and dirty uncheckpointed state is not silently preserved.

# Failure / recovery cases to implement

```text
maintenance runs overlap
candidate reactivates after initial query
provider destroy succeeds, DB update fails
provider close/destroy response lost
already-missing exact resource
one candidate failure in bounded batch
ProjectCoordinator operation starts/runs near dev-compute cleanup
cleanup diagnostics/DB unavailable
```

# Tests

Required coverage:

```text
bounded keyset candidate batch
atomic claim/lease overlap prevention
last-moment eligibility + ownership revalidation
exact Browser Run session close
exact build Sandbox destroy
provider success/local failure convergence
already-missing exact identity convergence
Project development compute protected during active operation
durable Project/checkpoint/snapshot state preserved
no auto-checkpoint
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check
# configured real disposable Browser/Sandbox cleanup fixture
```

# Documentation impact

Update maintenance/platform-infrastructure docs with:

```text
bounded scheduled batches
claim/revalidation pattern
ephemeral destroy semantics
intentional loss of uncheckpointed state
control-plane telemetry is diagnostic only
```

# Acceptance criteria

- [ ] scheduled cleanup is bounded and overlap-safe through durable claims;
- [ ] every provider destruction requires fresh Task-104 ownership + lifecycle revalidation;
- [ ] stale browser/build/Project-development compute can be cleaned by exact identity;
- [ ] provider success/local failure and already-missing states converge safely;
- [ ] development compute cleanup cannot race active Project workspace mutation and preserves durable truth;
- [ ] no auto-checkpoint or full-account destructive scan is introduced;
- [ ] real disposable fixture passes or is reported accurately;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when known-owned ephemeral cleanup is reliable and conservative. Do not purge persistent data, delete snapshots, process unknown orphans, or reconcile deployment activation.

# Non-goals

```text
- No production D1/GitHub/WfP purge.
- No dev-snapshot retention cleanup.
- No unknown-orphan adoption/deletion.
- No generic garbage-collector framework.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- candidate claim/revalidation:
- provider exact-identity cleanup:
- active-work protection:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
