# Task 79 — Project Creation Quota

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: enforce the Task-78 project-count limit atomically before any provider provisioning.

```text
- ProjectsService + PostgreSQL concurrency invariant
- <=2 milestones
- one race/claim failure model
- no browser/deployment quotas
```

## Goal

Prevent concurrent project creates from bypassing the configured beta project cap and guarantee that a quota-rejected create produces no GitHub repository or other provider side effect.

## Why now / dependency

Depends on Tasks 62, 78, and completed Task 115 vocabulary migration.

## Required context

Read:

```text
tasks/30-closed-beta-quotas-and-guardrails.md
tasks/62-convergent-project-create-recovery.md
tasks/78-beta-quota-policy-foundation.md
tasks/115-project-domain-vocabulary-migration.md
tasks/TEMPLATE.md engineering-quality gate
docs/code-architecture.md
docs/testing.md
apps/platform/src/projects/service.ts
packages/db/src/schema/projects.ts
Task-55 personal-workspace ownership representation
```

## Current implementation / starting map

Task 62 owns one durable project intent + deterministic GitHub repository convergence through the post-Task-115 `ProjectsService` and `projects` table. Insert quota enforcement into that authoritative create path **before** `RepositoryProvisioner.ensureRepository`.

A plain `SELECT count(*)` followed by `INSERT` in PostgreSQL's default isolation level is not sufficient under concurrent requests: two transactions can observe the same count and both insert.

## Locked decisions / invariants

```text
- durable PostgreSQL state decides VibeEasy project count;
- quota is scoped to the intended closed-beta owner (normally the personal workspace/user), not process instance;
- the atomic quota guard and project-row creation are one database critical section/invariant;
- provider calls happen only after the durable project intent/claim succeeds and outside the DB transaction;
- concurrent creates cannot cause the durable count to exceed the configured hard cap;
- retry/recovery of an already-created Task-62 durable intent does not consume a second slot;
- archived/tombstoned counting policy is explicit and chosen to avoid archive/create cycling as an easy cost bypass;
- rejected creates have one canonical expected quota error with safe typed details/next_action if useful;
- rejected create performs zero GitHub/provider operations;
- this is a safety cap, not billing.
```

## Implementation decisions still open

```text
- atomic mechanism after inspecting current schema: lock one stable workspace/owner row (`SELECT ... FOR UPDATE`), transaction-scoped advisory lock keyed by workspace, maintained counter with guarded update, or another simple PostgreSQL-native mechanism;
- whether archived projects continue counting for beta or only stop counting after later permanent purge (conservative default preferred);
- exact safe quota error details (`limit`, never internal workspace UUID).
```

## Scope

### Expected to change

```text
ProjectsService create path
small DB/schema change only if the chosen atomic mechanism genuinely requires it
canonical quota error/details if missing
PostgreSQL integration/concurrency tests
```

### Do not change in this task

```text
GitHub naming/convergence semantics
browser/deployment quotas
archive/purge implementation
billing/usage metering
generic quota reservation framework
```

## Engineering proof obligations

Prove with real PostgreSQL:

```text
- N concurrent distinct create intents at limit-1 result in at most one new counted project;
- the quota decision and project-row insert cannot be separated by a race window;
- same-intent Task-62 retry/resume does not re-run a quota reservation or consume a slot twice;
- quota rejection occurs before RepositoryProvisioner is invoked;
- DB transaction contains no GitHub/provider call;
- transaction rollback releases any lock/reservation and leaves no phantom consumed quota;
- archived-counting rule behaves consistently under concurrent archive/create where applicable;
- public error exposes product-level limit semantics only.
```

# Implementation playbook

## Milestone 1 — atomic database quota guard + project intent creation

### Deliverable

The Task-62 durable project-row claim cannot raise counted projects above the Task-78 limit under concurrency.

### Implementation direction

Choose the simplest PostgreSQL-native serialization point that already has stable ownership identity. A row lock on a durable workspace/owner row is often preferable to a new generic counter table when create volume is small. If using serializable isolation/advisory locks, document retry/lock-key semantics explicitly. Keep provider calls outside the transaction.

### Validate before continuing

Testcontainers integration launches concurrent creates with a barrier so transactions actually overlap; asserting sequential loops is insufficient.

**Gate:** concurrency test must fail against a naive count-then-insert implementation and pass against the chosen guard.

## Milestone 2 — provider-side-effect/error proof

### Deliverable

Quota-denied creates map consistently through REST/MCP and never call GitHub.

### Validate before continuing

Use a narrow fake `RepositoryProvisioner` that fails the test if called on denial, plus service/transport canonical error tests.

# Prohibited shortcuts specific to this task

```text
- `SELECT COUNT(*)` then INSERT with no lock/serializable invariant;
- process-global mutex/Map as a distributed quota guard;
- count in REST/MCP then call ProjectsService;
- reserve quota by creating GitHub first and deleting it when DB says no;
- hold DB transaction open while calling GitHub;
- treat a Task-62 retry of the same project intent as a fresh quota claim;
- exclude archived projects merely to make the test easier without considering archive/create abuse.
```

# Failure / recovery cases to implement

```text
many concurrent creates at boundary
transaction deadlock/serialization retry if chosen mechanism can produce it
same-intent retry after project row exists
transaction rollback after quota lock acquired
quota denial before provider call
archive/count boundary according to chosen policy
```

# Tests

```text
under limit succeeds
at limit rejects
barrier-synchronized concurrent creates cannot exceed cap
same-intent recovery does not double count
rejected create performs zero provider provisioning
rollback does not consume quota
REST/MCP canonical error parity
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

# Acceptance criteria

- [ ] project cap is enforced by a real PostgreSQL atomic/serialization invariant;
- [ ] concurrent creates cannot exceed the hard cap;
- [ ] same-intent recovery does not consume duplicate quota;
- [ ] rejected create produces no provider resource/call;
- [ ] counting policy is explicit and abuse-resistant;
- [ ] REST/MCP denial semantics match;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when project creation cost is bounded atomically; do not implement other quotas.

# Non-goals

```text
- No browser/deployment quotas.
- No billing/usage metering.
- No generic distributed quota framework.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- PostgreSQL atomic guard used:
- concurrent boundary test:
- provider-before/after-transaction proof:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
