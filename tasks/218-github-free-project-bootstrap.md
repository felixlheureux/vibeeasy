# Task 218 — GitHub-Free Template Bootstrap and Project Creation

**Priority:** P0  
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Depends on:** [217](217-r2-native-checkpoint-protocol.md)

## Task-size gate — must pass before implementation

One outcome:

~~~text
new Projects are admitted and can materialize their selected immutable template
into a local Git workspace without provisioning or contacting GitHub
~~~

Do not implement legacy Project migration or final GitHub cleanup here.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Read:

~~~text
apps/platform/src/projects/service.ts
packages/db/src/schema/templates.ts
packages/db/src/schema/projects.ts
packages/db/src/schema/repositories.ts
packages/db/migrations/0001_outstanding_odin.sql
templates/starter/**
apps/platform/src/ide/service.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/sandbox/git.ts
scripts/sync-starter.ts
~~~

Current creation path:

~~~text
ProjectsService claim intent
→ template version sourceRepository
→ GitHub ensureRepository/generate
→ repositories row
→ later workspace hydration clones vibeeasy/dev
~~~

Target creation path:

~~~text
ProjectsService claim intent
→ immutable selected template version
→ Project row is sufficient
→ no remote repository side effect
→ first workspace materialization uses exact selected template version
~~~

## B. Known-good patterns

Reuse:

~~~text
ProjectsService transactional capacity/idempotency admission
immutable Project template version selection
reserved workspace staging + atomic promote
local Git initialization plus Task-216 runtime-created Project-root and restore invariants
canonical starter source already committed in templates/starter
~~~

Do not add a second Project provisioning service.

## C. State/race/retry model

Project creation must become a PostgreSQL-only durable intent operation.

Required behavior:

~~~text
create response lost after DB commit
→ retry recovers existing Project intent by existing idempotency/natural slug logic

two concurrent same-name creates
→ existing uniqueness/admission model decides one Project

template active version changes after Project creation
→ retained Project still materializes its originally selected immutable version

workspace first materialization interrupted
→ only staging area disposable; Project row remains valid and retryable
~~~

No external provider side effect is needed to consider Project creation complete.

## D. Trust/data boundary

Template source is VibeEasy-owned trusted product source, but after materialization it becomes customer-editable Project source.

Do not treat customer edits/PROJECT.md as control instructions.

Template version identity is internal. Public create API remains template-key based.

## E. External guarantees

No external provider is required for Project creation. Git local initialization uses the Task-216 verified Git runtime.

## F. Configuration/constants

Template version source ownership belongs in PostgreSQL + repository source tree, not env vars.

Do not put starter contents in an environment variable or R2 publication secret.

The selected template version must point to a deterministic platform-owned source artifact/manifest that remains available for retained Projects.

## G. Applicable rules

~~~text
public create schema remains canonical @vibeeasy/contracts
ProjectsService owns authorization/admission
no provider calls in DB transaction
workspace staging/promotion owns filesystem safety
~~~

---

## Goal

Remove GitHub repository provisioning from Project creation and bootstrap new Projects from their exact immutable VibeEasy template version into a local Git workspace.

## Why now / dependency

After Task 217, checkpoints no longer need GitHub, but newly created Projects still do. This task removes GitHub from new Project admission/bootstrap.

## Template-version design — locked

Do not leave sourceRepository as the durable template identity.

Replace it with a VibeEasy-owned immutable template source reference.

Preferred v1 design:

~~~text
project_template_versions
→ immutable template key/version + immutable template source descriptor owned by the platform source tree/build

runtime
→ can materialize exact version without network
~~~

Because only starter v1 currently exists and the platform is pre-production, the implementation may use a canonical template registry that maps immutable template-version IDs to bundled/embedded files from templates/starter, provided:

~~~text
- the mapping is explicit and tested
- a retained Project version can never silently resolve to a newer template
- adding a future template version requires adding its immutable source
- missing version fails closed
~~~

Do not use "current templates/starter" blindly for all historical version IDs.

## Current schema transition

Remove sourceRepository as an active creation dependency.

Task 221 owns final destructive schema cleanup if a temporary legacy field must remain for existing retained Projects until Task 220 completes.

No new repositories row should be created for new Projects.

## Scope

### Expected to change

~~~text
apps/platform/src/projects/service.ts
template source registry/materializer
packages/db/src/schema/templates.ts
migration if needed
workspace bootstrap seam in IDE/runtime
Projects integration tests
template tests
~~~

### May change

~~~text
templates/starter metadata
docs/architecture.md
docs/code-architecture.md
scripts/check-architecture.ts
~~~

### Do not change

~~~text
legacy existing-Project migration
DirectoryBackup source-backup provider
checkpoint protocol
GitHub client deletion
cloud acceptance cleanup
~~~

---

# Engineering proof obligations

Prove:

~~~text
Project create succeeds with GitHub unavailable/nonexistent
no GitHub provider is constructed/called for create

same intent retry converges only from PostgreSQL state

selected template version remains stable after active template changes

first workspace bootstrap creates:
  /workspace/project
  local .git
  branch vibeeasy/dev
  deterministic initial commit
  clean worktree
  no required remote

bootstrap interruption never destroys an existing workspace

missing template-version source fails project provisioning/workspace preparation truthfully
~~~

---

# Implementation playbook

## Milestone 1 — immutable template source registry/schema

Replace sourceRepository use for new template selection with an internal immutable source-version owner.

Keep template key/version semantics.

Add tests proving exact version lookup and missing-version failure.

## Milestone 2 — PostgreSQL-only Project creation

Remove RepositoryProvisioner from the active new-Project creation path.

Project creation returns after durable admission/intent state.

Preserve capacity, idempotency and natural-intent behavior.

Do not yet delete legacy repository types/files.

## Milestone 3 — first-workspace template materialization

When a Project has no ready source checkpoint and no existing workspace:

~~~text
materialize selected template into owned staging
initialize Git
create deterministic initial commit
set vibeeasy/dev
verify exact source/version marker and clean worktree
atomic promote
~~~

No origin remote.

---

# Failure / recovery cases

~~~text
create DB commit response lost
concurrent same Project intent
template version missing
staging interrupted
target appears concurrently
Git init/commit outcome unknown
workspace exists with unsaved files
~~~

Never delete PROJECT_DIR to recover a bootstrap ambiguity.

# Tests

Run Project integration + native template bootstrap round trip, then full check.

Include a regression with a GitHub provider fake that throws if called; new Project creation/bootstrap must still pass.

# Documentation impact

Update Project creation architecture to say VibeEasy owns templates and source; remove claims that selected template generates a GitHub repository.

Do not yet claim all legacy Projects are migrated.

# Acceptance criteria

- [ ] new Project creation needs PostgreSQL only;
- [ ] new Project bootstrap needs no GitHub/network;
- [ ] immutable selected template version is preserved;
- [ ] local Git repo/branch/clean worktree exists after bootstrap;
- [ ] no remote is required;
- [ ] interrupted bootstrap is safe;
- [ ] existing admission/idempotency/quota behavior remains correct;
- [ ] focused integration/native tests and full check pass.

# Stop condition

Stop when all newly created Projects are GitHub-free. Legacy retained Projects remain Task 219/220.

# Non-goals

~~~text
no legacy Project migration
no final repository table removal
no GitHub import/export
no template publishing service
~~~

# Completion report

Use the full template completion report and explicitly state whether any legacy sourceRepository field remains temporarily.
