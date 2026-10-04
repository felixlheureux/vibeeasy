# Task 219 — Internal Source Hydration and Legacy Project Migration Seam

**Priority:** P0  
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Depends on:** [217](217-r2-native-checkpoint-protocol.md), [218](218-github-free-project-bootstrap.md)

## Task-size gate — must pass before implementation

One outcome:

~~~text
workspace hydration selects internal ready checkpoint source or exact template source,
while retained pre-migration Projects have one explicit bounded legacy import path
that creates their first internal R2 source checkpoint
~~~

This is the only task allowed to contain temporary legacy GitHub source import behavior. Task 221 removes it.

---

# Engineering-quality gate

## A. Current authoritative path

Read:

~~~text
apps/platform/src/ide/service.ts authorizedWorkspace
apps/platform/src/ide/runtime.ts
apps/platform/src/sandbox/git.ts
apps/platform/src/ide/development-checkpoints.ts
packages/db/src/schema/development-checkpoints.ts
packages/db/src/schema/repositories.ts
Task 216 DirectoryBackup restore
Task 217 checkpoint protocol
Task 218 template bootstrap
~~~

Current authorizedWorkspace requires repositories row and GitHub repository ID before every source operation.

Target:

~~~text
authorized Project
→ source state derived from Project checkpoint/template
→ runtime ensure/read/write hydrate internally
~~~

Provider repository identity must no longer be part of normal IDE authorization.

## B. Known-good pattern

Reuse:

~~~text
current checkpoint pointer in PostgreSQL
source backup record verify/retrieve
DirectoryBackup atomic restore
template bootstrap
ProjectCoordinator mutation lease
legacy Git hydration only as one explicit migration adapter
~~~

## C. State/race/retry model

Normal hydration:

~~~text
existing workspace
→ preserve/use after validation

cold + ready internal checkpoint
→ restore exact DirectoryBackup source backup

cold + no checkpoint
→ bootstrap exact selected template
~~~

Legacy migration:

~~~text
retained Project has no source_backup checkpoint but has legacy repository identity
→ one authorized migration operation hydrates legacy source
→ immediately creates an internal R2 source + DB checkpoint using current checkpoint protocol
→ verifies internal checkpoint
→ marks Project/source migration complete durably
~~~

A migration response loss must be reconcilable from current checkpoint metadata.

No repeated GitHub fetch after internal checkpoint is ready.

## D. Trust boundary

Legacy GitHub credentials/provider identity remain private and migration-only.

Normal runtime/service types must not leak them after cutover.

## E. External guarantees

Legacy GitHub is not a correctness dependency for new or already-migrated Projects.

It is only a temporary source importer for retained Projects that otherwise have no internal source backup.

If GitHub is unavailable during a legacy import, migration fails without changing current internal pointer.

## F. Configuration

Do not add new GitHub configuration.

Use existing legacy config only until Task 220 migration completes.

No new "useGitHubFallback" environment toggle. Migration status is durable Project/checkpoint state, not config.

## G. Applicable rules

~~~text
authorization first
ProjectCoordinator serializes mutation
durable state chooses normal vs legacy path
no hidden fallback after internal checkpoint exists
~~~

---

## Goal

Make internal checkpoint/template source the normal workspace hydration authority and provide one explicit temporary migration seam for retained GitHub-backed Projects.

## Why now / dependency

New Projects and new checkpoints are GitHub-free after Tasks 217–218, but retained Test1 and any other legacy Project must be migrated before GitHub code/config can be deleted.

## Locked decisions/invariants

~~~text
- normal WorkspaceSource no longer requires repository_full_name/repository_id
- current ready source backup outranks all legacy provider state
- no checkpoint means exact selected template for new/internal Project
- legacy Git path is explicit migration-only
- once internal ready checkpoint exists, legacy remote is never consulted again
- migration does not overwrite unsaved active workspace data
- no automatic broad migration of unknown Projects
~~~

## Scope

### Expected to change

~~~text
apps/platform/src/ide/service.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/sandbox workspace hydration
internal WorkspaceSource/source-state types
legacy migration helper/adapter
integration/native tests
~~~

### May change

~~~text
projects internal authorized context if needed
development checkpoint inspection API
docs architecture/testing
cloud fixture support for owned migration
~~~

### Do not change

~~~text
GitHub config/dependency deletion
repository schema deletion
final development migration execution
Task 193 final recovery
~~~

---

# Engineering proof obligations

~~~text
normal current-checkpoint restore
→ no GitHub provider/token/network

new no-checkpoint Project
→ template bootstrap

legacy Project migration
→ exact legacy source imported once
→ internal checkpoint durable
→ subsequent cold recovery succeeds with GitHub disabled

response loss after internal checkpoint finalize
→ migration retry inspects current pointer and converges

unsaved active workspace
→ not overwritten by legacy importer

corrupt/missing internal artifact
→ fail closed; never silently fall back to GitHub after internal checkpoint exists
~~~

---

# Implementation playbook

## Milestone 1 — provider-neutral WorkspaceSource

Replace normal repository-shaped WorkspaceSource with a provider-neutral internal source selection sufficient to resolve:

~~~text
current checkpoint source backup
or
selected template version
~~~

Remove repository lookup from ordinary authorizedWorkspace.

## Milestone 2 — internal cold hydration

Wire Task-216 restore and Task-218 template bootstrap into WorkspaceManager/Runtime.

Prove no network for normal cold source.

## Milestone 3 — temporary legacy importer

Add a narrow operator/cloud-acceptance-only migration path for retained legacy Projects.

It may reuse old GitHub hydrate once, but must call the normal R2-native checkpoint path to establish durable internal truth.

Do not expose arbitrary repository selectors publicly.

---

# Failure / recovery cases

~~~text
internal source backup missing/corrupt
template missing
legacy GitHub unavailable
legacy clone unknown
internal checkpoint after import partially completes
migration response lost
workspace active/dirty
~~~

# Tests

Add:

~~~text
cold current-checkpoint restore with GitHub seam throwing
new template cold bootstrap with GitHub seam throwing
legacy migration one-time transition
post-migration cold restore with GitHub seam throwing
no fallback on corrupt internal artifact
~~~

Use real DirectoryBackup restore for the core path.

# Documentation impact

Update architecture to make R2/PostgreSQL normal source authority and label GitHub legacy import as temporary until Task 221.

# Acceptance criteria

- [ ] normal IDE operations no longer require repository DB/provider identity;
- [ ] current checkpoint cold restore is R2-only;
- [ ] no-checkpoint new Project bootstrap is template-only;
- [ ] legacy Project can be migrated once to an internal checkpoint;
- [ ] migrated Project never consults GitHub again;
- [ ] no silent fallback from corrupt internal state to GitHub;
- [ ] unsaved workspace is preserved;
- [ ] focused/native/full checks pass.

# Stop condition

Stop when code supports safe one-time migration. Do not execute shared-development migration here.

# Non-goals

~~~text
no final GitHub deletion
no retention GC
no GitHub sync/export
~~~

# Completion report

Use template report and include the exact durable condition that disables legacy Git forever for a Project.
