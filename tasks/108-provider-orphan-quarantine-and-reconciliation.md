# Task 108 — Provider Orphan Quarantine and Reconciliation

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: detect bounded provider/local inventory discrepancies, quarantine ambiguous provider resources, and surface known-missing resources without automatic adoption or deletion.

```text
- provider inventory cursors + quarantine/discrepancy state
- <=3 milestones
- one bounded-observation/unknown-ownership model
- no destructive orphan purge and no deployment activation reconciliation
```

## Goal

Make provider inventory drift observable and conservatively classified so a resource that merely looks VibeEasy-owned can never be adopted or deleted from one observation, while durable records whose exact provider resources disappear are surfaced to the owning domain instead of silently recreated.

## Why now / dependency

Depends on Task 104 ownership proof and the final resource metadata created by browser/snapshot/D1/deployment work. Task 109 handles deployment-specific execution/cutover ambiguity separately.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/34-maintenance-and-reconciliation.md
tasks/104-maintenance-resource-ownership-foundation.md
docs/external-dependency-research.md
current provider adapters/resource metadata for only the resource kinds this task will inventory
current maintenance scheduling/claim conventions from Task 105
```

## Provider inventory strategy — revalidate before implementation

Do not assume every provider should be globally scanned the same way.

At task-authoring time, likely useful provider capabilities are:

```text
WfP
- dispatch-namespace script list/details/tags can enumerate candidate scripts;
- deterministic script name + namespace + VibeEasy ownership tags provide evidence.

R2 snapshots
- list under a VibeEasy-owned immutable snapshot/staging prefix is strongly consistent;
- object key alone is not enough for deletion, but useful for discrepancy inventory.

Browser Run
- listSessions/getSession can compare current provider sessions to locally persisted known session IDs;
- provider expiration is normal and local stale records may need reconciliation.

D1
- exact durable provider UUID is stronger than broad name scan;
- use list inventory only if current API pagination/metadata adds a real orphan-discovery signal beyond exact known-resource checks.

GitHub
- exact persisted numeric repository ID/full managed org identity is the primary proof;
- do not add an expensive organization-wide repository sweep merely for symmetry unless current provider APIs/permissions and beta scale justify it.

Sandbox
- logical Sandbox IDs are VibeEasy-owned; provider physical instance listings are not a reliable resource inventory/synchronization source and should not drive orphan deletion.
```

Implement inventory only for resource kinds where a supported bounded provider enumeration provides meaningful evidence. It is acceptable for some resource types to rely solely on local-known-resource exact GET checks.

## Locked decisions / invariants

```text
- provider inventory is observation, never destruction authority by itself;
- ownership classification uses Task-104 proof; name/prefix/tag alone is insufficient;
- first observation of a provider-only candidate creates/updates quarantine metadata only;
- repeated observation + grace does not magically prove ownership; it proves persistence of the discrepancy. Destructive follow-up still requires positive ownership evidence under a separate policy/task;
- automatic adoption is forbidden: durable product/resource records are never created merely because a provider object resembles VibeEasy state;
- known durable resource + provider missing is sent to the owning domain as a discrepancy/integrity/reconciliation signal; persistent data is never silently recreated empty;
- inventory pages/runs are bounded and rate-aware;
- inventory cursor/progress is durable enough that repeated bounded runs eventually cover the intended provider set rather than scanning page 1 forever;
- one provider timeout/rate-limit stops or defers that provider page safely without classifying unseen resources as missing;
- provider list APIs with eventual/incomplete semantics are not treated as definitive absence; exact GET is used when absence has correctness consequences;
- provider IDs remain internal/operator-only and never enter normal user/agent contracts;
- no provider inventory response body/customer content is logged wholesale.
```

## Implementation decisions still open

```text
- exact quarantine/discrepancy schema and state names;
- which resource kinds are worth provider enumeration for closed beta;
- per-provider page size/rate budget/schedule;
- exact durable scan cursor/checkpoint shape;
- exact re-observation/grace duration before an ambiguous orphan is escalated for manual/purge review.
```

## Scope

### Expected to change

```text
bounded inventory adapters for selected provider kinds
maintenance scan cursor/checkpoint state if needed
quarantine/discrepancy metadata
owner-domain missing-resource notification/state seams
focused pagination/rate/ambiguity tests
```

### Do not change in this task

```text
provider deletion of quarantined resources
automatic adoption
persistent purge policy
production deployment cutover reconciliation
generic all-provider controller framework
```

## External research questions

For each provider kind actually inventoried, verify current official:

```text
list pagination/cursor semantics
ordering stability if documented
filter/tag support
rate limits
exact GET semantics used to confirm a listed/missing identity
metadata/tags available for Task-104 proof
consistency guarantees of list vs exact read
```

If reliable ownership metadata cannot be obtained from a provider inventory, keep the resource quarantined/unactionable rather than adding a heuristic.

# Engineering proof obligations

Prove:

```text
- a bounded scan resumes from durable cursor/progress and eventually advances rather than repeatedly scanning the same first page;
- rate-limit/timeout does not reset progress or classify unobserved records as missing;
- provider-only first sighting creates quarantine only;
- repeated sighting updates last_seen/observation evidence but cannot become `known_owned` without Task-104 proof;
- provider candidate that disappears before grace is closed/resolved without destructive action;
- local known resource missing from list is confirmed by exact GET when absence matters;
- exact provider 404 for persistent known D1/WfP/GitHub/snapshot resource becomes an owning-domain incident/reconciliation signal, not auto-create;
- provider tag/name mismatch or duplicate-looking candidates remain ambiguous;
- scan concurrency/overlap cannot create unbounded duplicate quarantine rows; use stable provider-kind + provider-identity uniqueness where safe;
- no customer/app code/object body is downloaded just to inventory ownership when metadata is sufficient.
```

## Prohibited shortcuts for this task

```text
- list every resource in every provider on every hourly run;
- scan page 1 only with LIMIT N forever;
- `vibeeasy-` prefix or WfP tag alone => adopt/delete;
- repeated observation => ownership;
- list omission => definitive provider resource missing without exact confirmation where list consistency is not normative;
- provider resource exists but no DB row => automatically insert/adopt it;
- DB row exists but provider missing => recreate empty resource;
- physical Sandbox container-instance inventory used as logical orphan truth;
- exposing provider IDs in public APIs to help operators reconcile.
```

# Implementation playbook

## Milestone 1 — bounded resumable provider inventory

### Deliverable

Selected provider kinds can be scanned in small pages with durable progress/rate handling and normalized metadata only.

### Implementation direction

For each supported provider:

```text
load provider scan cursor/state
→ list one bounded page
→ normalize only identity/ownership metadata needed for comparison
→ compare against authoritative durable records / Task-104 proof
→ persist next cursor/progress + observations
```

Do not share one fake universal pagination abstraction if provider cursors differ materially; normalize only at the maintenance candidate/result layer.

### Validate before continuing

Tests cover multiple pages, timeout/rate limit, restart from cursor, empty page/end, and overlapping scanner invocation.

## Milestone 2 — quarantine provider-only discrepancies

### Deliverable

Provider-only candidates become durable quarantine records with first_seen/last_seen/observation evidence and ownership classification.

### Implementation direction

Record enough internal identity to re-inspect the exact candidate. No adoption/deletion action is attached to first observation. If Task-104 proof says foreign/ambiguous, retain that classification.

### Validate before continuing

Name-only/tag-only/duplicate-looking fixtures cannot become actionable known-owned resources.

## Milestone 3 — known-local/provider-missing signals

### Deliverable

The sweep also detects locally authoritative resources whose exact provider identity is missing and sends a bounded discrepancy to the owning domain/operator.

### Implementation direction

For persistent/high-value resources, confirm absence with exact GET. Mark the owning record as missing/integrity/reconciling according to its domain contract. Do not recreate or erase the local identity.

### Validate before continuing

D1/snapshot/WfP known-missing fixtures remain explicit incidents; Browser expired session may reconcile according to its ephemeral lifecycle contract.

# Failure / recovery cases to implement

```text
provider pagination/rate limit/timeout
scan cursor lost/stale
provider-only candidate seen once then disappears
resource name/tag resembles VibeEasy but proof missing/conflicts
local known resource omitted from list but exact GET succeeds
local known persistent resource exact GET returns missing
inventory provider unavailable for multiple runs
```

# Tests

Required coverage:

```text
bounded resumable pagination
rate-limit safe progress
stable quarantine uniqueness
first/repeated observation semantics
name/tag-only candidate never actionable
exact GET confirmation for important absence
known-missing persistent resource surfaced, not recreated
provider IDs remain internal/operator-only
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
# configured read-only provider inventory fixture for selected kinds
```

# Documentation impact

Update maintenance/operator docs with:

```text
which providers are inventoried
scan cadence/bounds
quarantine semantics
repeated observation != ownership
known-missing resource incident behavior
```

# Acceptance criteria

- [ ] provider inventory is bounded, resumable, and rate-aware;
- [ ] first/repeated orphan sightings create quarantine evidence only, never adoption/deletion;
- [ ] Task-104 positive ownership is still required for any future destructive action;
- [ ] known-missing persistent resources are exact-confirmed and surfaced safely, never recreated empty;
- [ ] provider list/telemetry limitations are not treated as stronger guarantees than documented;
- [ ] provider IDs remain internal/operator-only;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when provider/local inventory discrepancies are conservatively represented and diagnosable. Do not delete/adopt quarantined resources or reconcile deployment cutover races here.

# Non-goals

```text
- No immediate orphan deletion.
- No automatic provider-resource adoption.
- No generic provider inventory framework.
- No deployment cancellation/activation reconciliation.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- bounded scan progress:
- ownership/quarantine classification:
- known-missing confirmation:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
