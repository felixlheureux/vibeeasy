# Task 122 — Sandbox Backup Storage Foundation

**Priority:** P0

## Goal

Add one narrow, production-safe Sandbox backup/restore boundary backed by Cloudflare R2 so later workspace/template tasks can persist and restore `/workspace/project` snapshots without coupling application services to Cloudflare backup APIs.

## Why now / dependency

This is the first executable child of Task 121. Tasks 124–127 depend on one verified backup primitive and must not each invent their own R2/Sandbox integration.

## Required context

Read:

```text
- tasks/121-workspace-cold-start-acceleration.md
- docs/external-dependency-research.md
- docs/platform-infrastructure.md
- docs/testing.md
- apps/platform/src/sandbox/**
- apps/platform/wrangler.jsonc + generated-config path
- infra/**
```

Before coding, inspect the exact pinned `@cloudflare/sandbox` package/types and current official backup docs.

## Current implementation / starting map

```text
- apps/platform/src/sandbox/workspace.ts      # owns workspace preparation
- apps/platform/src/sandbox/**                # runtime/provider seam
- apps/platform/Dockerfile                    # current Sandbox runtime image
- config/ or @vibeeasy/config after Task 118 # environment/config ownership
- infra/**                                    # Cloudflare resources/bindings
```

Current gap:

```text
No R2 backup bucket/binding or VibeEasy-owned snapshot port exists.
WorkspaceManager knows only warm container state vs Git clone/install fallback.
```

## Locked decisions / invariants

```text
- Cloudflare backup handles/provider IDs remain internal.
- backup/restore is an acceleration primitive, never source truth.
- use one dedicated least-privilege backup bucket/binding owned by platform runtime.
- no raw Cloudflare backup objects cross application-service/public boundaries.
- no broad raw R2 client abstraction if Sandbox backup APIs already own storage mechanics.
- backup TTL and R2 lifecycle policy must be explicit; do not inherit defaults accidentally.
- backup failure must be distinguishable from source/runtime failure.
- Task 43 config projection rules remain mandatory.
```

## External research questions

Verify and record before coding:

```text
1. Exact createBackup/restoreBackup signatures in the pinned @cloudflare/sandbox build.
2. Exact Wrangler binding required by that build for production R2 backup storage.
3. DirectoryBackup serialization fields and whether restore accepts a deserialized handle directly.
4. TTL semantics, object naming/cleanup behavior, and R2 lifecycle interaction.
5. restore failure behavior for missing/expired/corrupt objects.
6. any production-only overlay/FUSE caveats that affect tests.
```

## Scope

Includes:

```text
- provision/configure backup R2 storage;
- expose a narrow typed VibeEasy backup port around Sandbox backup APIs;
- serialization/deserialization validation for durable metadata;
- focused tests for success + missing/invalid backup failure classification;
- docs/config changes directly required by this boundary.
```

### Expected to change

```text
- infra/**
- platform Wrangler/config generation
- apps/platform/src/sandbox/**
- relevant tests
```

### Do not change

```text
- project template model
- project creation API
- workspace checkpoint semantics
- WorkspaceManager boot selection
- runtime image contents beyond binding/config requirements
```

## Engineering proof obligations

```text
Happy path
- a sandbox directory can be backed up and restored through the VibeEasy port.

Trust boundary
- callers cannot choose arbitrary bucket/provider identities.

Failure
- missing/expired/corrupt backup is surfaced as a recoverable snapshot miss/error, not source corruption.

Configuration
- no secret/binding is forwarded beyond its required consumer.

Observability
- failure is diagnosable without leaking backup object/provider internals publicly.
```

## Implementation playbook

### Milestone 1 — Verify and wire provider capability

Add exact binding/config/IaC required by the pinned SDK.

Validate:

```bash
corepack pnpm typecheck
```

### Milestone 2 — Add narrow backup port

Wrap exact Sandbox APIs behind a small interface returning/storing only the metadata later tasks need.

Validate focused unit/runtime tests.

### Milestone 3 — Provider-backed proof

Add the smallest real-cloud/provider test proving backup + restore and failure classification.

## Verification ladder

```bash
# focused tests
corepack pnpm --filter @vibeeasy/platform test

# architecture/config
corepack pnpm check:architecture
corepack pnpm config:scan

# full deterministic gate
corepack pnpm check
```

Run the task-specific cloud proof separately; skipped/unconfigured is not a pass.

## Acceptance criteria

- [x] exact pinned SDK behavior is recorded from authoritative sources/types;
- [x] R2 backup storage is declared/bound with least privilege (OpenTofu apply pending cloud proof);
- [x] one narrow VibeEasy backup/restore seam exists;
- [x] backup handles can be validated/serialized for durable storage;
- [x] missing/invalid backup failure is distinguishable and recoverable;
- [x] focused + full deterministic validation is green;
- [ ] real-cloud backup/restore evidence is recorded (deferred to Task 127 at human request).

Implementation note (September 26, 2026): `@cloudflare/sandbox@0.13.0-next.751.1` and its matching container image expose `createBackup(BackupOptions)` and `restoreBackup(DirectoryBackup)`. The handle contains `id`, `dir`, and optional `localBucket`; VibeEasy stores only a validated version and UUID, then reconstructs a fixed `/workspace/project` restore target. Production requires `BACKUP_BUCKET` plus bucket-scoped R2 credentials; local development uses `localBucket: true`. SDK TTL is checked at restore time, while R2 lifecycle removes objects separately. The implementation is complete. The user deferred the real-cloud proof; the Doppler CLI had no keyring token in this session. Task 127 must verify the development bucket, real backup/restore, and missing-object fallback before its cloud acceptance can complete.

## Non-goals

```text
- No template catalog.
- No workspace boot optimization yet.
- No snapshot retention product policy beyond what this provider boundary requires.
- No generic object-storage framework.
```

## Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
