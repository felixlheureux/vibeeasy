# Task 34 — Maintenance, Cleanup, and Reconciliation — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original Task 34 combined resource inventory/ownership, scheduled ephemeral cleanup, development-snapshot retention, persistent purge, provider orphan handling, deployment activation/cancellation reconciliation, observability, and real destructive provider fixtures. These have different failure models and are separate executable tasks.

## Goal

Keep VibeEasy-owned provider state converged with durable product state and prevent abandoned closed-beta resources from accumulating, while never deleting a provider resource without proven ownership.

## Locked product invariants

```text
- never delete a provider resource unless VibeEasy ownership is proven;
- name prefix alone is never sufficient proof;
- cleanup of known-owned resources is distinct from reconciliation of discrepancies;
- scheduled maintenance runs in small bounded idempotent batches;
- provider calls happen outside DB transactions;
- ephemeral compute may disappear without deleting logical app/source/checkpoint state;
- development DB snapshots protect the only known-good ready state and surface missing/corrupt referenced data;
- archive alone does not synchronously purge persistent resources;
- persistent purge requires explicit tombstone/grace/ownership policy;
- unknown provider resources are quarantined before any destructive action;
- cancel requested/unknown activation is reconciled from observed provider truth, never request intent;
- no generic Kubernetes/cloud-controller framework is introduced.
```

## Executable child tasks

1. [`104-maintenance-resource-ownership-foundation.md`](104-maintenance-resource-ownership-foundation.md) — explicit resource inventory/ownership proof and bounded maintenance candidate seams.
2. [`105-ephemeral-resource-cleanup-workflow.md`](105-ephemeral-resource-cleanup-workflow.md) — scheduled Browser/build/dev-compute cleanup.
3. [`106-development-snapshot-retention-cleanup.md`](106-development-snapshot-retention-cleanup.md) — dev snapshot retention, temp/orphan cleanup, integrity handling.
4. [`107-persistent-resource-purge.md`](107-persistent-resource-purge.md) — tombstone/grace based known-owned persistent purge.
5. [`108-provider-orphan-quarantine-and-reconciliation.md`](108-provider-orphan-quarantine-and-reconciliation.md) — bounded provider inventory + orphan quarantine + known-missing signals.
6. [`109-deployment-outcome-reconciliation.md`](109-deployment-outcome-reconciliation.md) — activation/cancellation unknown-outcome convergence from provider truth.

## Parent completion condition

Task 34 is complete when Tasks 104–109 are complete and the designated real provider cleanup/reconciliation fixtures prove destructive work remains ownership-safe, bounded, and truthful.

Do not implement this parent directly.