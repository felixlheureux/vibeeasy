# Task 104 — Maintenance Resource Ownership Foundation

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: define the explicit durable Project/resource ownership evidence maintenance needs before any destructive cleanup or orphan reconciliation can run.

```text
- resource inventory model + owner-specific proof contracts
- <=3 milestones
- one safety failure model: never act destructively without positive ownership proof
- no scheduled deletion/reconciliation execution
```

## Goal

Give VibeEasy one explicit, typed way to determine whether a provider resource is known-owned by a Project/platform scope, ambiguous/quarantinable, or not actionable, using exact provider identity plus controlled account/namespace/bucket evidence—not names or age alone.

## Why now / dependency

Depends on production/browser/snapshot/deployment resources already existing (Tasks 71+, 85+, 88+, 94+). Tasks 105–109 consume this foundation.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/34-maintenance-and-reconciliation.md
docs/project-vocabulary.md
docs/code-architecture.md
docs/platform-infrastructure.md
docs/external-dependency-research.md
current browser session metadata
current Sandbox/Project/workspace metadata
Task-85 snapshot metadata/object keys
Task-88 production D1 resource metadata
Task-92 Workflow identity
Task-94 WfP candidate naming/tags
current GitHub repository metadata
```

## Current provider facts — revalidate before implementation

At task-authoring time, strong ownership signals available/expected include:

```text
Browser Run
- exact provider sessionId persisted internally;
- provider getSession(sessionId)/listSessions can confirm presence/state.

Sandbox
- logical Project sandbox ID is VibeEasy-derived/known;
- destroy targets that exact logical sandbox and destroys only its current physical container state;
- provider/container instance telemetry is not ownership identity.

R2 development snapshots
- private VibeEasy-owned bucket;
- immutable/content-addressed object key + Project-owned Postgres snapshot row + SHA-256/size;
- R2 Worker binding reads/list/delete are strongly consistent.

Production D1
- exact persisted provider database UUID/identity from Task 88;
- configured Cloudflare account is controlled platform state;
- deterministic name may help diagnostics but is not sufficient alone.

WfP deployment candidates
- exact deterministic script name from internal Project/deployment identity;
- controlled dispatch namespace;
- Task-94 provider tags/metadata tying Project/deployment/source/artifact where supported.

Workflow
- deterministic Workflow instance ID from internal deployment ID;
- Workflow is orchestration evidence, not production routing truth.

GitHub
- exact persisted numeric repository ID + full managed organization/name;
- configured GitHub App installation/org;
- deterministic repository name from internal Project identity;
- name alone is not sufficient because repositories may be renamed/recreated.
```

Authoritative provider docs/source for each kind must be rechecked when implementing its proof adapter.

## Locked decisions / invariants

```text
- destructive eligibility requires positive known-owned proof;
- `unknown`/`ambiguous` is a first-class safe result, not false;
- name/prefix/age alone never proves ownership;
- exact provider identity must be compared inside the expected controlled account/org/namespace/bucket;
- a provider resource whose identity conflicts with durable metadata is quarantined/escalated, never adopted/deleted automatically;
- public Project/user/tool contracts never expose provider identities used for maintenance proof;
- domain-owned metadata remains in focused typed tables where appropriate; do not create one universal JSON blob registry;
- maintenance depends on narrow domain/provider proof/query ports;
- proof functions are side-effect free; they do not delete/adopt/repair;
- native logical resources that are already deterministically addressable (for example Project Sandbox ID) need not be duplicated into a generic resource table;
- no generic Kubernetes-style cloud controller/reconciler framework.
```

## Implementation decisions still open

```text
- exact discriminated union/type representing known_owned / ambiguous / missing / foreign;
- minimal shared table only for resource kinds that genuinely lack durable identity today;
- exact last-used/lifecycle fields needed by later cleanup tasks;
- whether ownership evidence itself is computed on demand or stores a compact proof version/fingerprint for diagnostics.
```

## Scope

### Expected to change

```text
explicit resource metadata schema/migrations only where genuinely missing
maintenance ownership/proof domain types/interfaces
narrow provider/domain inspection adapters
bounded maintenance candidate query seams
focused DB/architecture/ownership tests
```

### Do not change in this task

```text
scheduled maintenance Workflow/Cron
provider delete/destroy calls
snapshot retention execution
persistent purge
orphan adoption/deletion
deployment reconciliation mutation
```

# Engineering proof obligations

For each resource kind later tasks may act on, prove the ownership contract identifies:

```text
known_owned
- durable exact identity matches provider object in expected account/org/namespace/bucket
- expected Project/deployment/snapshot relationship is intact

missing
- durable record exists but exact provider resource no longer exists

ambiguous
- provider resource resembles a VibeEasy resource but durable identity/metadata cannot prove it
- conflicting tags/name/ID or incomplete historical metadata

foreign
- explicit mismatch to configured ownership boundary
```

Also prove:

```text
- no proof adapter accepts caller/public provider IDs;
- no proof adapter mutates provider state;
- candidate query is bounded/keyset/limit-based and cannot load an entire provider inventory into memory;
- DB cascade/archive cannot erase the only provider identity needed for later safe cleanup;
- provider credential/config used for proof stays in provider adapter.
```

## Prohibited shortcuts for this task

```text
- `name.startsWith("vibeeasy-") => owned`;
- `created more than N days ago => safe to delete`;
- universal table with arbitrary JSON provider blobs because typed domain metadata is inconvenient;
- calling provider delete to discover whether identity is valid;
- trusting WfP tags without matching controlled namespace + durable Project/deployment identity;
- trusting DB provider ID without confirming expected configured account/org/namespace where cross-account ambiguity exists;
- using current container instance ID/status as Sandbox ownership identity;
- exposing provider IDs in public APIs so maintenance can round-trip them.
```

# Implementation playbook

## Milestone 1 — inventory authoritative durable resource ownership

### Deliverable

A documented/tested ownership matrix maps each managed resource kind to its durable Project/platform owner record and provider proof inputs.

### Implementation direction

Inventory at minimum:

```text
managed GitHub repository
logical Project development Sandbox/browser session
build Sandbox
R2 development snapshot object
Project production D1
WfP deployment candidate
Workflow instance (diagnostic/control)
```

Add schema only when the actual implementation lacks required identity/state. Preserve focused tables.

### Validate before continuing

Architecture/schema tests prove provider identity is available after normal Project archive/failure paths that later require cleanup.

## Milestone 2 — typed ownership proof ports

### Deliverable

Maintenance can ask domain/provider-specific inspectors for a bounded proof result without gaining generic provider access.

### Implementation direction

Use exact GET where identity is already known. Use provider list only where later orphan discovery genuinely requires it. Keep configuration/account/namespace checks inside the adapter.

### Validate before continuing

Table-driven tests prove:

```text
name-only → ambiguous
wrong account/namespace/org → foreign/ambiguous
exact ID + expected metadata → known_owned
local record + provider 404 → missing
conflicting tag/identity → ambiguous
```

## Milestone 3 — bounded candidate-query seams

### Deliverable

Later jobs can select small pages of locally known lifecycle candidates without mixing provider inventory scanning into DB business queries.

### Validate before continuing

Cursor/limit/race tests pass; no deletion is performed.

# Failure / recovery cases to implement

```text
resource lacks exact provider identity
provider exact GET unavailable/transient
name/tag resembles VibeEasy but identity missing
provider account/org/namespace mismatch
local metadata corrupt/conflicting
provider resource missing
```

# Tests

Required coverage:

```text
positive ownership proof
name-only rejection
foreign-boundary rejection
missing classification
ambiguous conflicting metadata
provider/internal IDs remain private
bounded candidate query
architecture dependency direction
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check:architecture
corepack pnpm check
```

Real provider read-only proof fixtures should be added only where a mock cannot prove the provider identity metadata used by later destructive tasks.

# Documentation impact

Update architecture/code-architecture/maintenance docs with the ownership matrix and the rule that **ambiguity is non-destructive**.

# Acceptance criteria

- [ ] every later destructible resource kind has explicit typed Project/platform ownership evidence;
- [ ] proof distinguishes known-owned/missing/ambiguous/foreign safely;
- [ ] name/prefix/age alone cannot authorize action;
- [ ] provider identity/config remains internal to domain/provider adapters;
- [ ] durable metadata preserves cleanup identity through normal lifecycle failures;
- [ ] later tasks have bounded local candidate-query seams;
- [ ] no universal provider blob/controller framework is introduced;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when destructive follow-up tasks can prove Project/resource ownership safely. Do not delete, quarantine, adopt, or repair provider resources yet.

# Non-goals

```text
- No scheduled maintenance Workflow.
- No provider deletion.
- No orphan adoption/quarantine mutation.
- No universal cloud resource registry/controller.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- resource ownership matrix:
- ambiguity/fail-closed behavior:
- bounded query boundaries:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
