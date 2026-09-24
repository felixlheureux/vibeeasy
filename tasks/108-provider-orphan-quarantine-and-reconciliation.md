# Task 108 — Provider Orphan Quarantine and Reconciliation

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: detect provider resources that appear VibeEasy-owned but lack matching durable records, quarantine them, and reconcile conservatively before any deletion/adoption.

```text
- provider inventory sweep + quarantine state
- <=3 milestones
- one orphan/unknown-ownership failure model
- no deployment activation reconciliation
```

## Goal

Make provider inventory discrepancies visible and safely quarantined so unknown resources are never immediately adopted or deleted from a single observation.

## Why now / dependency

Depends on Task 104 ownership proof and resource representations. Task 109 handles deployment-specific unknown outcomes separately.

## Required context

Read:

```text
tasks/34-maintenance-and-reconciliation.md
tasks/104-maintenance-resource-ownership-foundation.md
docs/external-dependency-research.md
current provider inventory/list APIs for supported resource kinds
```

## Locked decisions / invariants

```text
- unknown provider resource is never immediately deleted/adopted;
- VibeEasy ownership must be provable independently of name prefix;
- first observation records quarantine/first_seen state;
- repeated observation + grace policy is required before any destructive follow-up;
- DB-ready/provider-missing persistent data resource is surfaced, not silently recreated;
- provider inventories are bounded/infrequent, not giant hourly scans;
- provider IDs remain operator/internal only.
```

## Scope

Expected: bounded provider inventory/reconciliation sweep, quarantine metadata/state, focused tests. Do not delete quarantined resources in this task unless a later explicit purge policy is already proven and narrowly wired.

## External research questions

Verify current list/get APIs, pagination, tags/metadata/ownership identifiers, and rate limits for the resource kinds actually inventoried.

# Implementation playbook

## Milestone 1 — bounded provider inventory comparison

List a bounded page/set per supported provider kind and compare against authoritative durable records using Task-104 ownership evidence.

**Gate:** ambiguous/unowned resources cannot be classified as deletable.

## Milestone 2 — orphan quarantine state

Record first/repeated observations with safe internal identifiers and grace timestamps. Do not adopt or delete on first sighting.

## Milestone 3 — missing-known-resource reconciliation signals

When DB says ready but provider resource is missing, mark/report the discrepancy to the owning domain. Persistent data resources must not be silently recreated as empty.

# Failure / recovery cases to implement

```text
provider pagination/rate limit
resource name matches but ownership evidence missing
orphan seen once then disappears
known DB resource missing at provider
provider inventory timeout
```

# Tests

```text
first orphan quarantined
repeated observation/grace tracked
name-only candidate not actionable
known-missing persistent resource surfaced
bounded inventory/pagination
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
# configured provider inventory fixture where safe
```

# Documentation impact

Update maintenance/operator docs for quarantine and discrepancy semantics.

# Acceptance criteria

- [ ] unknown candidates are quarantined, not immediately deleted/adopted;
- [ ] ownership proof is required;
- [ ] inventory work is bounded;
- [ ] known-missing persistent resources are surfaced safely;
- [ ] provider IDs remain internal/operator-only;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when provider orphan/missing-state discrepancies are conservatively represented; do not resolve deployment activation races here.

# Non-goals

```text
- No immediate orphan deletion.
- No automatic adoption.
- No deployment cancellation reconciliation.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
