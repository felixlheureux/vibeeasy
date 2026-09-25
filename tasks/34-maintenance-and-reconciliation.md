# Task 34 — Maintenance, Cleanup, and Reconciliation — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> Maintenance spans ownership proof, scheduled ephemeral cleanup, snapshot retention, conditional persistent purge, provider inventory quarantine, and deployment outcome reconciliation. These have distinct destructive/failure models and remain separate executable tasks.

## Goal

Keep VibeEasy-owned Project/provider state conservatively converged with durable product state and prevent abandoned closed-beta resources from accumulating, while making **ambiguity non-destructive** and never deleting/adopting a resource from name/age/one provider observation alone.

## Final maintenance safety model

```text
local durable candidate query
→ durable maintenance claim/lease
→ fresh lifecycle eligibility check
→ Task-104 positive ownership proof by exact identity + controlled boundary
→ provider call outside DB transaction
→ exact response-loss reconciliation
→ guarded local terminal/update state
```

For provider inventory discrepancies:

```text
bounded provider enumeration
→ quarantine first_seen/last_seen evidence
→ Task-104 ownership classification
→ no automatic adoption/deletion
```

For deployment unknown outcomes:

```text
projects.active_deployment_id = production cutover truth
exact WfP candidate = provider candidate-resource truth
Workflow = orchestration evidence
insufficient evidence = remain reconciling
```

## Locked product invariants

```text
- only positive known-owned proof authorizes destructive provider action;
- name prefix, tag, age, repeated observation, or latest-provider-resource heuristics are never sufficient alone;
- cleanup of known-owned resources is distinct from quarantine/reconciliation of discrepancies;
- scheduled maintenance runs in small bounded overlap-safe batches with durable claims;
- every destructive candidate is revalidated immediately before provider call because lifecycle state may change after selection;
- provider calls happen outside DB transactions;
- provider success + local persistence failure retries the same exact identity and converges;
- provider timeout/response loss is inspected/reconciled; never switch to a similarly named resource;
- Browser cleanup uses exact session ID; Sandbox cleanup uses exact Project/logical-Sandbox ownership, not physical instance telemetry;
- ephemeral Project development compute may be destroyed without deleting durable Project source/checkpoint/DB-snapshot state and without silent auto-checkpoint;
- R2 snapshot cleanup protects the current/only-known-good Project checkpoint pointer and uses strong consistency rather than arbitrary sleeps;
- ready snapshot missing/corrupt is an integrity incident, not permission to silently reset user data;
- archive is logical and never triggers persistent purge;
- Task 107 executes only if explicit permanent-delete/tombstone semantics exist; purge preserves Project/provider ownership records until all external resources reconcile;
- provider-only unknown resources are quarantined; repeated observation does not create ownership;
- local-known persistent Project resource missing at provider is surfaced, never silently recreated empty;
- deployment reconciliation follows the final immutable-candidate + `projects.active_deployment_id` truth model; it does not ask WfP for a nonexistent active version;
- cancel_requested never means rollback/non-execution;
- no generic Kubernetes/cloud-controller/reconciler framework is introduced.
```

## Executable child tasks

1. [`104-maintenance-resource-ownership-foundation.md`](104-maintenance-resource-ownership-foundation.md) — typed known-owned/missing/ambiguous/foreign proof for each resource kind and bounded local candidate seams.
2. [`105-ephemeral-resource-cleanup-workflow.md`](105-ephemeral-resource-cleanup-workflow.md) — overlap-safe claimed/revalidated Browser/build/development-compute cleanup by exact Project/resource identity.
3. [`106-development-snapshot-retention-cleanup.md`](106-development-snapshot-retention-cleanup.md) — current-snapshot protection, superseded retention, exact R2 deletion/retry, quarantine, and integrity incidents.
4. [`107-persistent-resource-purge.md`](107-persistent-resource-purge.md) — **conditional** explicit permanent-delete/tombstone + grace + known-owned Project persistent purge; do not implement if archive/reopen is the only product lifecycle.
5. [`108-provider-orphan-quarantine-and-reconciliation.md`](108-provider-orphan-quarantine-and-reconciliation.md) — bounded resumable provider inventory, quarantine evidence, and exact-confirmed known-missing signals; no adoption/deletion.
6. [`109-deployment-outcome-reconciliation.md`](109-deployment-outcome-reconciliation.md) — monotonic unresolved deployment repair using `projects.active_deployment_id` + exact candidate + Workflow evidence, with no heuristic fallback.

## Parent completion condition

Task 34 is complete when Tasks 104–106, 108–109 are complete; Task 107 is complete only if permanent-delete semantics exist, otherwise it remains intentionally not applicable for closed beta. Required real provider cleanup/reconciliation fixtures must prove destructive work is Project-ownership-safe, bounded, revalidated, and truthfully reconcilable.

Do not implement this parent directly.