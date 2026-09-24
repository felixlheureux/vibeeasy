# Task 106 — Development Snapshot Retention Cleanup

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: enforce bounded retention and staged-object cleanup for Task-85 development DB snapshots without deleting the snapshot currently required for recoverable checkpoint state.

```text
- snapshot metadata + private R2 object lifecycle only
- <=3 milestones
- one retention/integrity/delete-reconciliation model
- no production-resource purge
```

## Goal

Delete superseded development DB snapshots and abandoned staged objects only after durable checkpoint/snapshot pointers prove they are no longer required, while surfacing missing/corrupt referenced snapshots as integrity incidents rather than silently resetting development data.

## Why now / dependency

Depends on Tasks 85–87, 78, and 104. This closes the snapshot retained-count/age guardrail in Parent Task 30.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/34-maintenance-and-reconciliation.md
tasks/85-development-db-snapshot-storage.md
tasks/86-checkpoint-source-db-coherence.md
tasks/87-development-db-restore-and-cloud-acceptance.md
tasks/104-maintenance-resource-ownership-foundation.md
tasks/78-beta-quota-policy-foundation.md
docs/external-dependency-research.md
current snapshot metadata/current-checkpoint pointer schema
current private R2 snapshot adapter
```

## Current provider research — revalidate before implementation

Current R2 Worker-binding consistency model:

```text
- object writes, reads, metadata updates, deletes, and list operations are strongly globally consistent;
- after a successful delete, subsequent reads/lists observe deletion without an application-level propagation sleep;
- bucket IAM/policy changes have different propagation characteristics and are not part of normal snapshot cleanup synchronization.
```

Task-85 snapshot storage is expected to use immutable/content-addressed object identity plus application-computed SHA-256/size rather than treating R2 ETag as canonical content identity.

Authoritative source to re-check:

```text
https://developers.cloudflare.com/r2/reference/consistency/
current R2 Worker binding API/types
```

## Locked decisions / invariants

```text
- the snapshot referenced by the current durable source+DB checkpoint pointer is protected regardless of age/count;
- the only known-good ready snapshot is never deleted while a replacement is writing, staged, outcome-unknown, or not durably selected;
- a snapshot becomes superseded only after a newer ready snapshot is atomically associated with a newer/current durable checkpoint according to Task 86;
- retention count/age is applied after protected-pointer/current-known-good exclusions;
- immutable staged/upload objects may be cleaned after a conservative TTL only when Task-104 ownership is proven and no durable snapshot row/checkpoint pointer references them;
- object with no matching metadata is quarantined/observed before deletion; first sighting is not deletion authorization;
- ready metadata + missing/corrupt object is an integrity incident; never silently initialize an empty local DB or delete metadata to hide it;
- customer SQL/snapshot bytes never enter logs, traces, public errors, or diagnostic JSON;
- provider delete happens outside DB transactions;
- delete success + local metadata update failure retries the same exact object key/row and converges;
- no R2 bucket lifecycle rule may delete snapshots broadly if it cannot honor the Postgres current/known-good pointer semantics;
- no arbitrary sleep is used for R2 delete/list/read propagation.
```

## Implementation decisions still open

```text
- exact retained-count/age defaults from Task-78 policy;
- exact quarantine/first-seen state for untracked owned-looking objects;
- exact delete-intent/lease fields if current snapshot row states are insufficient;
- whether superseded metadata is retained as tombstone/audit after object deletion or compacted later.
```

## Scope

### Expected to change

```text
snapshot cleanup candidate query/eligibility policy
snapshot delete-intent/handler
private R2 delete/head/list usage
snapshot quarantine/integrity states only if needed
focused retention/concurrency/integrity tests
```

### Do not change in this task

```text
production D1/GitHub/WfP purge
development checkpoint creation/restore semantics
provider orphan sweeps outside the snapshot bucket/prefix
generic object-store GC
```

# Engineering proof obligations

Prove:

```text
- current checkpoint snapshot is impossible to select even if oldest/over retention cap;
- replacement snapshot in writing/staged/unknown state does not make old known-good eligible;
- once a newer ready snapshot is atomically current, old superseded snapshots can become eligible according to count/age;
- candidate is reloaded/revalidated immediately before delete so a concurrent checkpoint pointer change cannot delete newly protected state;
- two cleanup workers cannot independently delete/process the same snapshot without a durable claim/predicate;
- R2 delete targets exact immutable key from known-owned metadata;
- successful R2 delete can be verified directly without propagation sleep;
- R2 delete response loss is reconciled by exact object read/head: absent after known-owned delete intent is converged success;
- delete succeeds then DB update fails → retry is harmless and targets same key;
- ready row + missing/checksum-mismatched object becomes explicit integrity issue and is protected from metadata cleanup;
- untracked object must survive quarantine/grace/repeated observation before any later deletion policy can act;
- customer contents are never inspected/logged merely to determine retention.
```

## Prohibited shortcuts for this task

```text
- `ORDER BY created_at LIMIT old` deletion without current-pointer exclusion/revalidation;
- bucket lifecycle expiration rule over the entire snapshot prefix;
- deleting the old snapshot as soon as a replacement upload starts;
- treating `metadata missing` as proof an R2 object is garbage on first sighting;
- sleeping after R2 delete to wait for consistency;
- using filename age/name prefix alone as ownership;
- clearing corrupt/missing ready metadata and silently starting fresh DB;
- buffering/decompressing customer SQL just to calculate cleanup eligibility;
- provider delete inside the DB transaction.
```

# Implementation playbook

## Milestone 1 — protected-set + retention eligibility

### Deliverable

One deterministic eligibility function/query separates:

```text
protected/current
writing/staged/unknown
ready retained by count/age
superseded eligible
integrity-blocked
```

### Implementation direction

Compute protection from durable checkpoint/snapshot association first. Apply retention policy only to unprotected superseded ready snapshots. Use deterministic ordering/tie-breakers.

### Validate before continuing

Property/table tests prove the current/only-known-good snapshot cannot be selected across count=0, age exceeded, concurrent replacement, and equal timestamps.

## Milestone 2 — exact idempotent object deletion

### Deliverable

Eligible known-owned snapshots are claimed, revalidated, deleted by exact R2 key, and converged locally.

### Implementation direction

```text
claim eligible snapshot
→ commit
→ reload current pointer/eligibility + Task-104 ownership
→ R2 delete exact key
→ optionally direct head/get to reconcile unknown result
→ persist deleted/tombstone state
```

R2 strong consistency means no propagation sleep is necessary.

### Validate before continuing

Inject delete success/local DB failure, lost delete response, already absent exact object, and candidate becoming current between query and delete.

## Milestone 3 — staged-object quarantine + integrity incidents

### Deliverable

Abandoned staging objects can be cleaned conservatively while ready referenced corruption becomes visible and blocks silent reset.

### Implementation direction

For object-without-row/list discoveries, record quarantine/first-seen and require Task-104 ownership + grace/re-observation before later destructive action. For row/current-pointer missing object or checksum mismatch, mark/report integrity incident and retain metadata for recovery/operator diagnosis.

# Failure / recovery cases to implement

```text
only/current ready snapshot selected by raw retention
replacement still writing/staged/outcome unknown
candidate becomes current after initial query
R2 delete succeeds, DB update fails
R2 delete response lost/already absent
ready metadata/current pointer but object missing
checksum mismatch
untracked object appears once then disappears
```

# Tests

Required focused coverage:

```text
current/only-known-good never deleted
count + age retention after protection exclusions
concurrent pointer change revalidation
idempotent exact-key delete/retry
R2 strong-consistency no-sleep behavior
orphan quarantine before destructive eligibility
missing/corrupt referenced snapshot surfaced/protected
no customer SQL in telemetry/errors
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
# configured private R2 snapshot cleanup fixture
```

# Documentation impact

Update maintenance/architecture docs for:

```text
current snapshot protection
retention count/age semantics
R2 strong-consistency synchronization
integrity incident vs reset
quarantine-before-delete
```

# Acceptance criteria

- [ ] retention is bounded without ever selecting the current/only-known-good snapshot;
- [ ] superseded snapshots become eligible only after a newer ready durable association is proven;
- [ ] exact-key deletion/retry is idempotent and uses R2's real consistency model rather than sleeps;
- [ ] untracked staged objects are quarantined before destructive eligibility;
- [ ] missing/corrupt referenced snapshots become explicit integrity incidents, not silent resets;
- [ ] customer data remains out of logs/errors;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when development snapshot retention is bounded and integrity-safe. Do not purge production resources or build a generic object-store collector.

# Non-goals

```text
- No production D1/GitHub/WfP purge.
- No generic R2 garbage collector.
- No silent development DB reset policy.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- protected snapshot set:
- delete/retry consistency:
- integrity/quarantine behavior:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
