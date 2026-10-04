# Task 219 — Internal R2 Source Hydration Cutover

**Priority:** P0  
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Depends on:** [217](217-r2-native-checkpoint-protocol.md), [218](218-github-free-project-bootstrap.md)

## Task-size gate — must pass before implementation

One outcome only:

~~~text
workspace hydration uses only internal source state:
current DirectoryBackup checkpoint or exact immutable template

there is no legacy GitHub importer,
no compatibility fallback,
and no migration state machine for pre-cutover Projects
~~~

The product is still development-only. The user explicitly authorized deleting old development Project/source/checkpoint state instead of preserving backward compatibility. Task 220 owns the controlled development reset/cutover.

---

# Engineering-quality gate

## A. Current authoritative path

Read:

~~~text
apps/platform/src/ide/service.ts authorizedWorkspace
apps/platform/src/ide/runtime.ts
apps/platform/src/sandbox workspace hydration
apps/platform/src/ide/development-checkpoints.ts
packages/db/src/schema/development-checkpoints.ts
Task 216 DirectoryBackup restore
Task 217 checkpoint protocol
Task 218 template bootstrap
~~~

Current code may still carry repository-shaped authorization/source assumptions from the GitHub-backed model.

Target:

~~~text
authorized Project
→ inspect current internal checkpoint
→ if ready source backup exists: restore exact DirectoryBackup record
→ otherwise: materialize exact selected immutable template
→ local Git only
~~~

Provider repository identity must not participate in normal IDE authorization or hydration.

## B. Known-good pattern

Reuse:

~~~text
current checkpoint pointer in PostgreSQL
source backup record verify/retrieve
DirectoryBackup atomic restore
exact immutable template bootstrap
ProjectCoordinator mutation lease
local Git identity/cleanliness verification
~~~

Do not add a migration adapter.

## C. State / race / retry model

Hydration is intentionally small:

~~~text
active prepared workspace
→ validate and continue using it
→ never replace dirty/active source implicitly

cold + ready internal checkpoint
→ load exact source-backup metadata
→ restore DirectoryBackup
→ verify expected local Git HEAD/branch/cleanliness

cold + no current checkpoint
→ materialize Project's selected immutable template version
→ initialize/verify local Git

cold + checkpoint claims source backup but metadata/object is missing or invalid
→ fail closed
→ do not fall back to GitHub
→ do not silently rebuild from template
~~~

The distinction between "no checkpoint yet" and "checkpoint exists but is unusable" must be explicit. Corrupt durable state is not equivalent to a new Project.

## D. Trust boundary

Normal source hydration has no GitHub provider identity, credentials or repository selector.

Public callers cannot choose:

~~~text
R2 object key
DirectoryBackup provider record
Git commit SHA
template filesystem path
legacy repository URL/ID
~~~

These are internal durable state.

## E. External guarantees

Use the exact DirectoryBackup guarantees established and tested by Tasks 215–216.

No GitHub availability assumption is allowed anywhere in the hydration path.

## F. Configuration

Add no GitHub compatibility toggle and no migration feature flag.

Do not create:

~~~text
useGitHubFallback
legacySourceMode
migrationComplete
preferRemote
~~~

The durable checkpoint/template state is sufficient.

## G. Applicable rules

~~~text
authorization first
ProjectCoordinator serializes mutation
internal durable state chooses checkpoint vs template
corrupt internal state fails closed
no provider fallback
no compatibility layer
~~~

---

## Goal

Make internal DirectoryBackup/template state the only Project source hydration authority.

## Why now / dependency

Tasks 217–218 establish the new checkpoint and bootstrap paths. Before GitHub backend removal, normal source reads/edits/ensure must stop depending on repository rows/provider identity.

Because pre-cutover development Project data is explicitly disposable, there is no reason to build and later delete a one-time importer.

## Locked decisions / invariants

~~~text
- normal WorkspaceSource does not require repository_full_name/repository_id
- ready current source backup restores from DirectoryBackup only
- a genuinely new/no-checkpoint Project boots from its exact selected template version
- invalid existing checkpoint state fails closed
- GitHub is never consulted as fallback
- old development Projects are not made backward compatible here
- Task 220 may delete all pre-cutover development Project-domain state
- local Git remains, remote Git is not required
~~~

## Scope

### Expected to change

~~~text
apps/platform/src/ide/service.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/sandbox workspace hydration
internal WorkspaceSource/source-state types
integration/native tests
~~~

### May change if required

~~~text
projects internal authorized context
development checkpoint inspection API
docs architecture/testing
cloud fixtures for fresh owned Project proof
~~~

### Do not change

~~~text
final GitHub package/config/schema deletion — Task 221
development reset execution — Task 220
Task 193 final acceptance
completed Tasks 215–216
~~~

Do not add any legacy importer/helper even temporarily.

---

# Engineering proof obligations

~~~text
current-checkpoint restore
→ DirectoryBackup only
→ no GitHub provider/token/network/repository row required

new no-checkpoint Project
→ exact selected template only

corrupt/missing recorded source backup
→ fail closed
→ no GitHub fallback
→ no template fallback masquerading as recovery

active dirty workspace
→ not overwritten by cold hydration logic

lost response during restore/ensure
→ normal observation/reconciliation semantics remain bounded
→ no blind second mutation

local Git after restore/bootstrap
→ expected branch/HEAD/cleanliness
→ no required remote
~~~

---

# Implementation playbook

## Milestone 1 — provider-neutral WorkspaceSource

Replace repository-shaped normal WorkspaceSource/authorization inputs with the minimum internal source state needed to resolve:

~~~text
current checkpoint source backup
or
selected immutable template version
~~~

Remove ordinary repository lookup from `authorizedWorkspace` and adjacent IDE source paths.

### Validate before continuing

Focused service/domain tests must prove repository identity is not needed for authorized source operations.

## Milestone 2 — internal cold hydration

Wire Task-216 restore and Task-218 template bootstrap into the authoritative WorkspaceManager/runtime path.

Keep the states explicit:

~~~text
ready checkpoint
new/no checkpoint
invalid checkpoint
active workspace
~~~

### Validate before continuing

Use a GitHub seam that throws if touched. Both checkpoint restore and template bootstrap must remain green.

## Milestone 3 — delete hydration compatibility residue

Remove source-hydration branches/types/tests whose only purpose is remote GitHub clone/fetch/repository identity.

Do **not** wait for Task 221 to delete obsolete runtime hydration behavior if this task owns it. Task 221 owns provider/config/schema/package cleanup after the replacement path is proven.

---

# Failure / recovery cases

~~~text
source backup metadata missing
R2/DirectoryBackup object missing or corrupt
template version missing
active workspace dirty
restore response lost/transport interrupted
checkpoint references invalid expected Git SHA
~~~

Correct behavior is fail closed or reconcile internal state. None may trigger GitHub.

# Tests

Add/adjust the smallest meaningful coverage for:

~~~text
cold current-checkpoint restore with any GitHub seam throwing
new template cold bootstrap with any GitHub seam throwing
repository row absent while normal internal hydration succeeds
invalid internal artifact does not fall back to GitHub/template
active dirty workspace is not overwritten
restored/bootstrap local Git has no required remote
~~~

Use real DirectoryBackup restore for the core runtime proof where Task-216 test infrastructure already supports it.

# Verification ladder

~~~bash
# focused IDE/runtime hydration tests
<existing focused commands>

# native runtime where restore behavior is exercised
corepack pnpm test:native

# repository gate
corepack pnpm check
~~~

Do not add a separate migration test suite.

# Documentation impact

Update active architecture docs so source hydration has exactly two valid durable origins:

~~~text
ready internal DirectoryBackup checkpoint
exact selected immutable template for a Project with no checkpoint
~~~

There is no GitHub compatibility/import phase.

# Acceptance criteria

- [ ] normal IDE operations require no repository DB/provider identity;
- [ ] current-checkpoint cold restore is DirectoryBackup/R2-only;
- [ ] genuine no-checkpoint Project bootstrap is exact-template-only;
- [ ] corrupt/missing recorded durable state fails closed;
- [ ] no GitHub fallback/importer exists in hydration;
- [ ] active unsaved workspace is not overwritten;
- [ ] local Git works without a required remote;
- [ ] focused/native/full checks pass.

# Stop condition

Stop when the authoritative hydration path is fully internal and contains no legacy migration behavior.

Do not execute the development reset here; Task 220 owns that.

# Non-goals

~~~text
no legacy Project preservation
no GitHub importer
no dual source-of-truth
no GitHub sync/export
no production rollout
no final provider/config/schema/package deletion
~~~

# Completion report

Use the task template report and explicitly state:

~~~text
normal hydration inputs
how no-checkpoint vs corrupt-checkpoint is distinguished
proof that GitHub/repository identity is absent
proof that local Git requires no remote
~~~
