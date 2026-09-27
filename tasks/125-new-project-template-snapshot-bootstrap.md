# Task 125 — New-Project Template Snapshot Bootstrap

**Priority:** P0

## Goal

Make the first development workspace for a newly created Project restore its recorded TemplateVersion snapshot into `/workspace/project`, attach the generated Project's own Git identity, and start the dev server without clone + dependency install when the snapshot is valid.

## Why now / dependency

Runs after Task 124. The template catalog and published snapshot now exist; this task wires only the new-Project cold path.

## Required context

Read:

```text
- tasks/121-workspace-cold-start-acceleration.md
- tasks/122–124 completion reports
- apps/platform/src/sandbox/workspace.ts
- apps/platform/src/sandbox/git.ts
- apps/platform/src/projects/**
- apps/platform/src/github/client.ts
- packages/db template/project schema
```

## Current implementation / starting map

Current first ensure on a cold physical sandbox does:

```text
configure Git access
→ git clone vibeeasy/dev
→ pnpm install when dependencies are not present/prepared
→ start dev server
```

## Locked decisions / invariants

```text
- this path applies only when the Project has no prior ProjectWorkspaceSnapshot and has a recorded TemplateVersion snapshot;
- restored template files must not inherit template repository `.git` identity;
- generated Project repository/branch remains canonical Git identity;
- source bytes after Git attachment must match the durable generated Project revision or the optimization is abandoned;
- dependency fingerprint/runtime compatibility must be validated before declaring prepared;
- if template snapshot restore or Git attachment verification fails, fall back to existing Git clone/install path;
- fallback is correctness behavior, not an error requiring Project recreation;
- no public snapshot/provider IDs are exposed.
```

## External research questions

Verify exact restore mount semantics in pinned SDK and whether the restored directory can be safely initialized/fetched/reset into the Project repository without violating overlay constraints. Use official Cloudflare + Git behavior, not assumptions.

## Scope

Includes:

```text
- detect eligible new-Project bootstrap;
- restore recorded TemplateVersion snapshot;
- establish Project-specific `.git` identity/remotes/branch without importing template Git history;
- verify exact durable Project development SHA/source;
- reuse installed dependencies only when fingerprint matches;
- fall back to existing hydrate/install path on any invalid snapshot condition;
- truthful timing/diagnostic fields distinguishing template restore vs fallback.
```

### Expected to change

```text
- apps/platform/src/sandbox/workspace.ts
- apps/platform/src/sandbox/git.ts or a narrow adjacent helper
- project/template metadata query seam
- focused workspace/runtime tests
```

### Do not change

```text
- checkpoint semantics
- existing-project snapshot creation/restore
- template publication
- project creation convergence
```

## State / race / retry model

```text
Authoritative source:
GitHub generated Project repository + vibeeasy/dev revision.

Snapshot:
optimization only.

Repeated ensure:
ProjectCoordinator/workspace coordination must prevent two conflicting physical preparations for the same generation; preserve current serialization model.

Lost/failed restore:
fall back to Git hydrate/install; do not mark snapshot as source truth.
```

## Engineering proof obligations

```text
- valid snapshot avoids clone + pnpm install on first cold workspace;
- resulting Git remote/repository/branch is the generated Project, never template repo;
- HEAD/source matches expected durable Project revision;
- dependency mismatch triggers install or fallback before ready;
- missing/expired/corrupt/incompatible snapshot reaches ready through existing fallback;
- timing data truthfully identifies restore vs fallback work.
```

## Implementation playbook

### Milestone 1 — Restore eligibility and template snapshot restore

Resolve Project TemplateVersion through internal metadata and restore it only for eligible first-workspace state.

### Milestone 2 — Project Git identity + exact revision verification

Attach/fetch/reset to Project `vibeeasy/dev` without carrying template Git identity.

### Milestone 3 — Fallback + tests/timings

Prove all invalid snapshot states converge through existing clone/install path.

## Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check:architecture
corepack pnpm check
```

Provider-backed latency proof belongs to Task 127.

## Acceptance criteria

- [x] first cold workspace restores the recorded template snapshot when valid;
- [x] valid fast path does not clone or run pnpm install;
- [x] Project Git identity and exact durable revision are correct after restore;
- [x] template `.git` identity cannot leak into Project workspace;
- [x] invalid snapshot safely falls back to current Git/install path;
- [x] timings distinguish template-restore vs fallback path;
- [ ] focused + full deterministic validation is green.

Implementation note (September 27, 2026): First-bootstrap eligibility is an atomic PostgreSQL claim, with existing Projects backfilled as already claimed. A compatible published backup restores into isolated staging; Git attachment verifies the generated Project branch and clean source before copying prepared files into `/workspace/project`. A failed/missing backup takes the original Git hydration and dependency installation path. Focused tests, all repository test tiers, architecture, lint, documentation, configuration, and Sandbox parity checks passed. The final combined `corepack pnpm check` rerun was declined at the container-access prompt after formatting-only gate fixes, so the last checkbox remains open. Real Cloudflare overlay acceptance remains Task 127.

## Non-goals

```text
- No existing-project resume.
- No checkpoint snapshot creation.
- No warm pool.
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
