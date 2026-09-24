# Task 31 — Production D1 Provisioning and Migrations — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original Task 31 combined durable provider-resource identity, Cloudflare D1 provisioning/reconciliation, exact-source migration bundles, migration replay semantics, deployment binding integration, and real provider acceptance. These are separate executable outcomes.

## Goal

Provision the first real per-app D1 only during production deployment, migrate it from the exact deployed source, and attach it to the production Worker as the canonical `DB` binding without importing development preview rows.

## Locked product invariants

```text
- ordinary development/preview/checkpoint creates zero real app D1 databases;
- exactly one standard production D1 resource is owned per app;
- durable expected provider identity/claim exists before provider creation where the current D1 API supports client-supplied UUID creation;
- provider calls happen outside DB transactions after durable intent/claim;
- provider create timeout/lost response is reconciled by exact expected identity/GET when supported, not by creating a new random DB or adopting a similar name;
- deterministic names/tags are diagnostics/ownership support, never sole ownership proof;
- migrations come from the exact intended production source SHA/bundle, never mutable interactive workspace/current branch;
- migration ordering/replay is deterministic and failure/unknown outcome blocks later activation until reconciled;
- production migration implementation uses the pinned/current supported D1 mechanism after inspecting Wrangler/API source/behavior; do not blindly shell to a remembered `wrangler d1 migrations apply` path if its SQL splitting/trigger/replay semantics are unsuitable;
- already-applied migration identity/ledger semantics are verified rather than re-running arbitrary repository scripts;
- production source rollback does not imply database rollback;
- development DB snapshot data is never implicitly imported into production;
- production binding name is exactly `DB`;
- WfP provider upload payload/binding types stay inside the production publisher adapter;
- D1 provider IDs/names never become ordinary public agent/user fields;
- per-app D1 creation is dynamic platform runtime infrastructure, not OpenTofu.
```

## Executable child tasks

1. [`88-production-d1-resource-provisioning.md`](88-production-d1-resource-provisioning.md) — durable one-per-app production D1 identity + exact-identity convergent provider provisioning.
2. [`89-exact-source-d1-migrations.md`](89-exact-source-d1-migrations.md) — exact-SHA migration bundle + researched ordered replay-safe production migration execution/ledger semantics.
3. [`90-production-d1-binding-integration.md`](90-production-d1-binding-integration.md) — provider-neutral internal `DB` binding descriptor and Workers-for-Platforms publisher integration fixture.

## Parent completion condition

Task 31 is complete when Tasks 88–90 are complete and a real disposable production Worker candidate can bind/query the migrated app D1 while development remains independent and provider create/migration retries are proven duplicate-safe.

Do not implement this parent directly.