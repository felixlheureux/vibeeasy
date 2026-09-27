# Task 124 — Template Workspace Snapshot Publication

**Priority:** P0

## Goal

Create a controlled publication path that builds an exact template source revision into a prepared `/workspace/project`, snapshots it through the Task-122 backup seam, and atomically activates that immutable TemplateVersion only after verification succeeds.

## Why now / dependency

Runs after Task 123. New-project bootstrap cannot trust a template version until there is a verified prepared snapshot attached to it.

## Required context

Read:

```text
- tasks/121-workspace-cold-start-acceleration.md
- tasks/122 and 123 completion reports
- scripts/sync-starter.ts or Task-119/120 replacements
- templates/starter/**
- apps/platform/src/sandbox/**
- apps/platform/Dockerfile
- packages/db template schema from Task 123
```

## Current implementation / starting map

Today the starter is synchronized to GitHub and its dependencies are only prefetched into the runtime image. There is no publish operation that materializes an installed template filesystem and stores a versioned backup.

## Locked decisions / invariants

```text
- publication is explicit; editing template source does not silently mutate an active TemplateVersion.
- source revision is immutable and recorded.
- snapshot contains prepared source + dependencies but not template repository `.git` identity.
- `node_modules/.vite` is excluded/removed before backup.
- snapshot runtime compatibility version is recorded.
- no version becomes active until build, backup, and restore verification succeed.
- publication may be retried safely for the same template source revision without creating ambiguous multiple active versions.
- old versions remain addressable by Projects already bound to them.
```

## External research questions

Re-check exact pinned backup API behavior, exclusion options, restore validation, and any size limits relevant to prepared template directories.

## Scope

Includes:

```text
- maintainer/operator publication command or narrowly equivalent workflow;
- exact template revision checkout/materialization;
- dependency installation using canonical package manager/runtime;
- cleanup of volatile caches and template Git metadata;
- create backup + restore verification;
- durable TemplateVersion metadata update and atomic activation;
- focused deterministic tests plus provider-backed publication proof.
```

### Expected to change

```text
- scripts/** or canonical tooling location
- packages/db template version access
- apps/platform/src/sandbox backup seam consumers as needed
- tests/docs for publication workflow
```

### Do not change

```text
- projects.create semantics
- WorkspaceManager new/existing boot selection
- Project checkpoint flow
- runtime image into a per-template image
```

## State / retry model

```text
Authoritative source revision:
exact Git commit SHA of template source.

Atomic activation:
TemplateVersion becomes active only after verified backup exists.

Lost response:
retry resolves by template key + exact source revision/version identity and inspects durable publication state rather than blindly creating another active version.
```

## Engineering proof obligations

```text
- prepared snapshot restores with package.json/lockfile/node_modules present;
- snapshot has no inherited template `.git` identity;
- volatile Vite cache is absent;
- failed install/backup/restore does not activate version;
- concurrent/retried publication cannot produce two active versions for one template;
- previously active version remains usable if a new publication fails.
```

## Implementation playbook

### Milestone 1 — Publication state + command

Define the exact revision/version identity and operator entrypoint.

### Milestone 2 — Build and backup

Materialize template, install, sanitize, and create backup through Task 122.

### Milestone 3 — Restore verification + activation

Restore in a clean sandbox, assert prepared invariants, then atomically mark the version active.

## Verification ladder

```bash
# focused unit/service/tool tests
...

corepack pnpm check:architecture
corepack pnpm check
```

Run real Cloudflare publication/restore proof separately.

## Acceptance criteria

- [x] one command/workflow publishes a version from an exact source SHA;
- [x] snapshot includes installed dependencies and excludes `.git` + volatile Vite cache;
- [x] restore is verified before activation;
- [x] failed publication preserves prior active version;
- [x] retry/concurrency cannot create ambiguous active versions;
- [ ] provider-backed publication evidence passes;
- [x] full deterministic gate is green.

Implementation note (September 27, 2026): Publication command, private Worker operation, immutable PostgreSQL publication metadata, verified Sandbox backup/restore path, and failure/concurrency tests are implemented. The deterministic gate passed before the final Dockerfile edit. The development migration and Worker deployed, but real publication of starter revision `976eed108e9e1441c6e05315cd2b14586ed9ed1a` failed before activation: Cloudflare reported `/usr/bin/mksquashfs` missing from the Sandbox image. `squashfs-tools` is now declared in the Dockerfile but has not been deployed or verified. Temporary R2 secrets used for the attempt were removed from the development Worker. Complete this task by provisioning bucket-scoped R2 credentials, redeploying the Worker, rerunning publication and restore proof, and rerunning the deterministic gate with Docker available.

## Non-goals

```text
- No new Project boot path yet.
- No existing Project snapshot creation.
- No template UI/marketplace.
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
