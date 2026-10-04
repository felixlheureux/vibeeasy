# Task 227 — Remove Legacy GitHub Starter Publication Tooling

**Priority:** P0
**Parent:** [214](214-r2-source-durability-github-removal.md)
**Depends on:** [221](221-remove-github-backend.md)
**Successor:** [226](226-canonical-postgres-schema-migration-baseline.md)

## Task-size gate — must pass before implementation

One mergeable outcome:

```text
templates/starter + the immutable Task-218 registry are the only active starter source,
and no GitHub starter publication/sync tooling remains
```

Task 221 is currently in flight. Re-read `main` before editing and preserve everything it already removed. Do not reopen, resize, or rewrite Task 221.

**External cleanup already completed:** the user manually deleted the legacy `vibeeasy/starter` GitHub repository on 2026-10-04. Independent GitHub lookup returned 404. This task does not add provider-admin credentials or deletion tooling.

---

# Engineering-quality gate

## A. Current authoritative starter path

Task 218 already established:

```text
templates/starter/**
→ bundled immutable template registry/source_ref
→ selected immutable ProjectTemplateVersion
→ offline Sandbox materialization
→ local Git workspace
```

No GitHub starter repository is required for Project creation, first workspace materialization, checkpointing, cold hydration, or recovery.

The obsolete publication path historically was:

```text
templates/starter
→ scripts/sync-starter.ts
→ root starter:sync command
→ GitHub vibeeasy/starter
```

At authoring, before Task 221 completes, `scripts/sync-starter.ts` still clones `<GITHUB_ORGANIZATION>/starter.git`, copies `templates/starter`, commits, and pushes `main`. Root `package.json` still exposes `starter:sync`.

Task 221 may remove some or all of these first. Implement only the remaining gap.

## B. Replacement owner

Reuse Task 218 exactly:

```text
template identity
→ PostgreSQL selected template version + bundled immutable source descriptor

template bytes
→ committed templates/starter source/build artifact

runtime bootstrap
→ internal offline materializer

GitHub starter
→ no role
```

There is no replacement publication service.

## C. State / retry model

Repository cleanup is deterministic:

```text
sync script present
→ delete

starter:sync present
→ delete

publication CI/docs/config present
→ remove

already absent because Task 221 removed it
→ verify absence and preserve Task-221 work
```

The remote repository deletion is already complete and is not repeated here.

## D. Trust and credential boundary

Do not reintroduce GitHub credentials for starter cleanup.

Explicitly prohibited:

```text
new GITHUB_TOKEN requirement
new admin/operator deletion script
new backend repository-delete endpoint
restoring Platform GitHub App credentials
personal/admin token in committed code
```

## E. Schema boundary

Task 226 owns final schema cleanup for obsolete template/provider metadata, including any remaining `project_template_versions.source_repository` or repository/provider template fields and the historical migrations that created them.

Do not add a compatibility migration here.

---

## Goal

Remove all remaining GitHub starter publication tooling and active references so the bundled immutable starter is the only source of starter template bytes.

## Why now / dependency

Task 218 already proved offline GitHub-free bootstrap, and the remote `vibeeasy/starter` repository is deleted. Leaving `starter:sync`, `sync-starter.ts`, publication CI, or publication docs behind would advertise a dead architecture and encourage agents/operators to recreate it.

Task 226 should build the final PostgreSQL baseline only after this external starter-source model is fully retired.

## Required context

Read current:

```text
tasks/218-github-free-project-bootstrap.md
tasks/221-remove-github-backend.md
templates/starter/**
scripts/sync-starter.ts if still present
package.json
packages/db/src/schema/templates.ts
packages/config/**
docs/architecture.md
docs/local-development.md
docs/configuration.md
docs/testing.md
.github/workflows/**
other CI/tooling files that mention starter publication
```

## Locked decisions / invariants

```text
- templates/starter is the canonical VibeEasy-owned starter source
- Task-218 immutable source_ref/version mapping remains authoritative
- vibeeasy/starter must not be recreated
- no starter mirror
- no starter sync/publish command
- no starter publication CI workflow
- no starter-publication credential/config owner
- no replacement template publication service
- Task 221 in-flight work is preserved
- Task 226 owns DB/schema residue
```

## Scope

### Expected to change if still present after Task 221

```text
scripts/sync-starter.ts
root package.json starter:sync
CI/workflow starter-publication steps
docs referring to GitHub starter publication/sync
config/tooling references used only for starter publication
architecture checks if useful to prevent reintroduction
```

### Do not change

```text
Task 221 implementation/completion record
templates/starter contents merely for cleanup
Task-218 immutable template registry semantics
Project creation/bootstrap behavior
checkpoint/hydration behavior
PostgreSQL schema/migrations — Task 226
Neon development database — Task 220
unrelated GitHub repositories
```

---

# Engineering proof obligations

## Repository proof

```text
scripts/sync-starter.ts absent
starter:sync package command absent
no CI/workflow publishes templates/starter to GitHub
no active docs instruct starter GitHub publication
no config/secret requirement exists solely for starter publication
no active code points at vibeeasy/starter as template source
```

## Product proof

```text
Project creation remains GitHub-free
template bootstrap remains offline/network-free
immutable starter version/source_ref remains stable
starter tests/build continue using templates/starter internally
local Git needs no remote
```

## External evidence

```text
vibeeasy/starter repository lookup → 404 / absent
```

This external deletion is already complete. This task records/verifies absence only.

---

# Implementation playbook

## Milestone 1 — remove remaining publication tooling

Re-read current `main` after Task 221.

Delete any remaining:

```text
scripts/sync-starter.ts
starter:sync package command
starter publication CI/workflow logic
starter publication token/config ownership
active docs describing GitHub starter synchronization
```

If Task 221 already removed an item, preserve its work and do not recreate it.

## Milestone 2 — prove internal starter authority

Run the existing Task-218/template/starter proof without any GitHub starter assumption. Verify exact starter version lookup, stable source_ref, offline bootstrap/local Git, and starter build/tests.

Do not redesign Task 218.

## Milestone 3 — final absence audit

Confirm local publication tooling, active publication docs/config/CI, and remote `vibeeasy/starter` are all absent.

---

# Failure / recovery cases

```text
Task 221 already removed publication code
→ preserve it and continue with absence proof

active CI/docs still reference starter repo
→ remove the actual consumer

template bootstrap unexpectedly requires remote
→ fail; repair through the Task-218 internal source path

remote repo unexpectedly exists again
→ report architectural regression; do not add automated deletion tooling
```

# Tests / verification

```bash
corepack pnpm test:starter
corepack pnpm check:architecture
corepack pnpm config:scan
corepack pnpm check
```

No new timeout/retry policy.

# Documentation impact

Active docs must state:

```text
templates/starter is internal platform source
Project bootstrap uses immutable bundled template versions
there is no GitHub starter mirror
there is no starter sync/publish command
```

Historical completed tasks may still describe the old GitHub model as historical evidence; do not rewrite them to pretend it never existed.

# Acceptance criteria

- [ ] `scripts/sync-starter.ts` is absent;
- [ ] root `starter:sync` command is absent;
- [ ] no CI/tooling path publishes starter source to GitHub;
- [ ] no current docs/config require starter-publication credentials;
- [ ] no active code references `vibeeasy/starter` as template source;
- [ ] bundled immutable starter is the sole active template source;
- [ ] Project bootstrap remains offline/GitHub-free;
- [ ] focused/full deterministic checks pass;
- [x] `vibeeasy/starter` remote repository was manually deleted and independently observed absent before implementation;
- [ ] Task 226 can remove obsolete template-provider schema without preserving publication compatibility.

# Stop condition

Stop when repository/tooling/docs contain no active starter-publication path and the bundled starter remains green.

Do not continue into the PostgreSQL baseline squash; Task 226 owns that.

# Non-goals

```text
no remote repository deletion tooling
no new template publishing service
no user templates/marketplace
no GitHub integration/export
no schema/migration rewrite
no Neon reset
```

# Completion report

Report:

```text
Implemented:
Task-221 changes preserved:
Publication script/command removal:
CI/docs/config removal:
Internal starter authority proof:
Remote absence verification:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
```
