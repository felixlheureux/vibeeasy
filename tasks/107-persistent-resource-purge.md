# Task 107 — Persistent Resource Purge After Grace Period

**Priority:** P0 — conditional on explicit permanent-delete product semantics

## Task-size gate — must pass before implementation

One outcome: purge one explicitly tombstoned Project's known-owned persistent resources conservatively after grace periods, preserving ownership evidence until every supported external resource reaches a terminal reconciled state.

```text
- persistent Project purge state machine + owner-specific provider deletes
- <=3 milestones
- one destructive delete/unknown-outcome/resume model
- no unknown-orphan discovery or deployment activation reconciliation
```

**Hard prerequisite:** if the product still supports only logical archive/reopen and has no explicit permanent-delete/tombstone state, do not implement this task. Leave it queued/not-applicable. Do not invent permanent deletion merely because this file exists.

## Goal

When—and only when—the product has an explicit permanent-delete intent, make VibeEasy retire access and later remove the Project's known-owned persistent provider resources after a conservative grace period, with resumable exact-identity reconciliation and no accidental deletion caused by archive, name matching, or incomplete local state.

## Why now / dependency

Depends on Tasks 63, 88–90, 94–95, 104, and a real explicit permanent-delete/tombstone contract. Task 108 handles unknown provider orphans separately.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/34-maintenance-and-reconciliation.md
tasks/63-project-rename-and-archive-lifecycle.md
tasks/88-production-d1-resource-provisioning.md
tasks/94-workers-for-platforms-staging-publisher.md
tasks/104-maintenance-resource-ownership-foundation.md
docs/project-vocabulary.md
docs/external-dependency-research.md
current Project lifecycle/tombstone schema if it exists
current exact provider ownership records/adapters for GitHub, D1, WfP, snapshots
```

## Locked decisions / invariants

```text
- archive/reopen semantics never trigger persistent purge;
- permanent purge requires explicit Project-level tombstone/delete intent recorded durably before provider deletion;
- grace period begins from durable delete/tombstone intent, not last activity or provider age;
- tombstoned Project is removed from ordinary product use/routing before destructive provider purge, but ownership metadata remains durable;
- exact provider IDs/ownership tags/namespace/org/account evidence are retained until each resource is terminally reconciled;
- do not cascade-delete the Project/resource rows before external cleanup is complete;
- each provider resource has its own durable purge state/attempt outcome so partial Project purge can resume;
- every provider delete performs a fresh Task-104 ownership proof + still-tombstoned/grace check immediately before the external call;
- provider calls happen outside DB transactions;
- already-missing is converged success only after exact known-owned identity + durable delete intent;
- delete response loss is reconciled with exact provider GET/identity when supported; never switch to a different similarly named resource;
- high-value persistent data (production D1, GitHub source) is purged later/more conservatively than disposable inactive WfP candidates unless explicit product policy says otherwise;
- no missing production D1/repository is automatically recreated during purge;
- GitHub delete permission is not broadened implicitly: if the installed GitHub App/token lacks or intentionally omits repository deletion, record a blocked/manual terminal state rather than changing permissions in this task;
- production WfP candidates are immutable deployment resources; current/active relationship is DB-owned through `projects.active_deployment_id`. Purge may delete them only after the Project is definitively tombstoned and no normal production routing can select them;
- customer data/source contents never enter cleanup logs/errors.
```

## Implementation decisions still open

```text
- exact purge metadata shape (Project-level purge intent + per-resource states);
- exact grace periods per resource class from product/operator policy;
- exact safe provider deletion order after inspecting dependencies;
- whether final local Project row becomes a compact tombstone/audit record or is physically deleted after all resources converge;
- whether GitHub source deletion is enabled at all for closed beta.
```

## Scope

### Expected to change

```text
Project permanent-delete/tombstone/purge state only if already product-supported
bounded purge candidate query/claim
per-resource purge progress/state
owner-specific provider delete handlers
focused destructive/retry/provider fixture tests
```

### Do not change in this task

```text
archive semantics
provider permission policy except consuming already-approved credentials
unknown-orphan discovery/deletion
deployment activation/cancellation reconciliation
backup/export product features
```

## External research questions

Before coding, for every provider resource actually purged verify current official API semantics for:

```text
exact GET/DELETE identity
already-missing response
ambiguous timeout/response-loss reconciliation
deletion irreversibility/recovery windows
required permissions
rate limits/batch constraints
provider dependency ordering if one resource references another
```

At minimum re-check Cloudflare D1 database deletion, WfP dispatch script deletion, R2 snapshot object deletion, and GitHub repository deletion if GitHub deletion is enabled.

# Engineering proof obligations

Prove:

```text
- archive-only Project can never become a purge candidate;
- permanent-delete intent is durable and grace-expired before any destructive provider call;
- ordinary product access/routing is disabled for tombstoned Project before persistent deletes begin;
- provider ownership records survive until after provider deletion is proven/reconciled;
- two maintenance workers cannot independently purge the same Project/resource through separate claims;
- fresh ownership + tombstone/grace eligibility is revalidated immediately before each delete;
- provider success + local update failure retries the exact same resource ID and converges;
- provider delete timeout/lost response uses exact GET/known identity to classify absent/still-present/unknown;
- partial purge can resume from per-resource states without replaying completed destructive operations unnecessarily;
- current production pointer cannot cause dispatch after tombstone; no provider candidate is deleted while it could still receive ordinary traffic;
- GitHub deletion-disabled configuration leaves an explicit operator-visible blocked/manual state without broadening permissions;
- final local metadata cleanup cannot erase unresolved provider ownership evidence.
```

## Prohibited shortcuts for this task

```text
- treating archive as permanent delete;
- deleting/cascading Project DB row first and then trying to discover provider resources by name;
- `name startsWith vibeeasy => delete`;
- deleting all provider resources in parallel without dependency/routing analysis;
- changing GitHub App/provider permissions automatically so cleanup can succeed;
- blindly retrying DELETE after unknown outcome without exact identity inspection;
- recreating missing D1/repository to make state consistent;
- deleting the active WfP candidate while ordinary Project routing can still select it;
- one giant DB transaction around provider deletes;
- marking Project fully purged while any high-value resource remains unknown/blocked.
```

# Implementation playbook

## Milestone 1 — explicit purge intent, grace, and preserved ownership state

### Deliverable

A permanent-delete-capable Project can become a bounded purge candidate only through an explicit durable tombstone + grace period; all resource ownership metadata remains available.

### Implementation direction

Use a Project-level purge state with per-resource progress rather than cascading deletion. Disable normal product actions/routing according to the existing lifecycle contract while retaining internal provider identities.

### Validate before continuing

Tests prove archive never qualifies, grace cannot be bypassed by clock/order mistakes, and unresolved provider identities remain queryable after tombstone.

## Milestone 2 — resumable exact per-provider purge

### Deliverable

Supported known-owned persistent resources can be deleted one resource/state at a time and reconciled exactly.

### Implementation direction

For each resource:

```text
atomically claim resource purge step
→ commit
→ reload Project tombstone/grace + Task-104 ownership
→ provider DELETE exact identity outside tx
→ reconcile absent/still present/unknown
→ persist terminal deleted/blocked/retryable/unknown state
```

Choose dependency/order conservatively. A likely shape is disposable inactive WfP candidates/snapshots before production D1/source repository, but lock actual order only after provider/resource dependency research.

### Validate before continuing

Inject response loss, provider 404/already absent, local DB failure after provider delete, and blocked provider permission.

## Milestone 3 — real disposable persistent-resource fixture + terminalization

### Deliverable

A fixture-owned tombstoned test Project purges only intentionally permissioned resources and reaches terminal Project purge state only after every required resource is reconciled.

### Implementation direction

Use fail-closed environment/account/org/namespace assertions. Capture direct provider diagnostics before cleanup. GitHub deletion test runs only when explicit fixture permission/policy is configured; absence is reported as unavailable/blocked, not solved by expanding permissions.

# Failure / recovery cases to implement

```text
archive mistaken for delete
purge grace not elapsed
candidate Project becomes non-tombstoned/reopened before irreversible delete (if reopen is allowed during grace)
ownership proof missing/conflicting
provider delete succeeds, DB update fails
provider delete response lost
provider exact resource already absent
partial multi-resource purge
GitHub deletion permission intentionally absent
active production routing not yet disabled
```

# Tests

Required focused coverage:

```text
archive never purges
explicit tombstone + grace required
fresh ownership proof before delete
resource identities preserved through purge
partial/retried purge convergence
already-missing exact identity convergence
unknown outcome remains unresolved
blocked permission does not broaden credentials
active production inaccessible before candidate deletion
terminal local cleanup waits for all required resource states
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
# configured disposable persistent-resource purge fixture
```

If permanent-delete product semantics do not exist, the correct completion report is that the task remains intentionally not executable; do not create them here.

# Documentation impact

If implemented, update product/maintenance/operator docs with:

```text
archive vs permanent delete distinction
grace/reopen policy
provider deletion order/permissions
irreversibility/blocked states
retained tombstone/audit behavior
```

# Acceptance criteria

- [ ] task executes only when explicit permanent-delete/tombstone semantics already exist;
- [ ] archive alone can never trigger persistent purge;
- [ ] Project tombstone + grace + fresh Task-104 ownership proof precede every delete;
- [ ] provider ownership records survive until all external resources are reconciled;
- [ ] partial/lost-response purge resumes by exact identity without permission broadening;
- [ ] ordinary Project routing/use is disabled before persistent provider deletion;
- [ ] terminal purge is withheld while a required resource is unknown/blocked;
- [ ] real fixture is reported accurately;
- [ ] `corepack pnpm check` is green when implementation is applicable.

# Stop condition

Stop when known-owned Project persistent purge is conservative, resumable, and terminally truthful. Do not process unknown provider orphans or invent permanent deletion if it does not exist.

# Non-goals

```text
- No unknown-orphan deletion/adoption.
- No archive-triggered purge.
- No automatic provider permission expansion.
- No automatic recovery/recreation of lost persistent data.
- No backup/export product feature.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- tombstone/grace gate:
- preserved ownership + deletion ordering:
- partial/unknown outcome recovery:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
