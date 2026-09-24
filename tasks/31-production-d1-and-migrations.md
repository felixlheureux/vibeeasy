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
- provider calls happen outside DB transactions after durable intent/claim;
- unknown/retried provider creation converges to the same owned resource;
- migrations come from the exact production source SHA;
- migration ordering/replay is deterministic and failure blocks activation;
- production source rollback does not imply database rollback;
- development DB snapshot data is never implicitly imported into production;
- production binding name is exactly `DB`;
- D1 provider IDs/names never become ordinary public agent/user fields;
- per-app D1 creation is dynamic platform runtime infrastructure, not OpenTofu.
```

## Executable child tasks

1. [`88-production-d1-resource-provisioning.md`](88-production-d1-resource-provisioning.md) — durable one-per-app production D1 identity + convergent provider provisioning.
2. [`89-exact-source-d1-migrations.md`](89-exact-source-d1-migrations.md) — exact-SHA migration bundle + ordered replay-safe production migration execution.
3. [`90-production-d1-binding-integration.md`](90-production-d1-binding-integration.md) — provider-neutral internal `DB` binding descriptor and publisher integration fixture.

## Parent completion condition

Task 31 is complete when Tasks 88–90 are complete and a real disposable production worker can bind/query the migrated app D1 while development remains independent.

Do not implement this parent directly.