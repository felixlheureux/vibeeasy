# Task 219 — Internal R2 Source Hydration Cutover

**Status:** Complete — 2026-10-04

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

- [x] normal IDE operations require no repository DB/provider identity;
- [x] current-checkpoint cold restore is DirectoryBackup/R2-only;
- [x] genuine no-checkpoint Project bootstrap is exact-template-only;
- [x] corrupt/missing recorded durable state fails closed;
- [x] no GitHub fallback/importer exists in hydration;
- [x] active unsaved workspace is not overwritten;
- [x] local Git works without a required remote;
- [x] focused/native/full checks pass.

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

## Completion report

Implemented:
- `HeadlessIdeService` authorizes the Project, selects its immutable template descriptor, and resolves mutable checkpoint state only after Project lease acquisition through `WorkspaceSourceService`.
- Normal hydration inputs are local branch, selected template version/source descriptor and, when current, the internal DirectoryBackup integrity record plus expected Git SHA. Repository rows, provider repository IDs, tokens and remote selectors are absent.
- Cold source uses the current DirectoryBackup record or the exact template only for a Project with no pointer, no checkpoint attempts and zero checkpoint sequence. A recorded legacy/unusable checkpoint fails closed. Removed remote clone/fetch hydration and remote-head DB selection.
- Prepared source retains active edits across checkpoint changes. Source restore validates local Git without a remote. An intact checkout after lost restore return is inspected before preparation; it is never restored again automatically.
- Checkpoint capture consumes prepared local source under the same coordinator capability without cold-recovery selection. A known unfinished first attempt blocks cold hydration but permits an explicit new checkpoint from prepared source.

Engineering evidence:
- Authoritative path reused: Project authorization → ProjectCoordinator lease → internal source metadata → WorkspaceManager → Task-216 restore / Task-218 bootstrap; source-paired D1 restoration remains through DevelopmentDbRestoreService.
- Atomicity/concurrency: mutable source selection follows lease admission; immutable metadata/object selects the exact source; native restore/no-clobber template promotion precedes the prepared marker. No transaction spans a provider call.
- Configuration/constants: existing deadlines and bounds retained; prepared schema version is now 3, a correctness constant. Removed dead Git-policy timing and renamed hydration diagnostics to source hydration. No flags, environment variables, timeout changes or compatibility adapters added.
- Service edit/read tests moved intact to PostgreSQL integration instead of extending obsolete Drizzle doubles. AX uses an explicit narrow source-selection fixture. The configuration scanner checks executable JS/TS for Worker environment reads rather than bundled customer-template JSON; its all-file secret scan remains intact.
- Shortcuts avoided: no GitHub fallback/importer, template fallback for a recorded checkpoint, dirty source replacement, destructive restore replay, deployment or development reset.

Research:
- Checked pinned `@cloudflare/sandbox` 1.0.0 `index.d.mts` and current [DirectoryBackup reference](https://developers.cloudflare.com/sandbox/reference/directory-backups/), plus the [September 30 SDK 1.0 release note](https://developers.cloudflare.com/changelog/post/2026-09-30-sandbox-sdk-1-0/).
- Restore verifies integrity before atomic replacement; connection loss can leave replacement uncertain. VibeEasy retains its absent-target restriction and exact observational reconciliation rather than using the SDK's destructive repeat as recovery.
- Installed skill examples predate the stable 1.0 release; implementation follows pinned types/current documentation and existing verified adapters. No dependency upgrade.

Tests:
- Focused unit/runtime adapters: 62 passed.
- Focused hydration/checkpoint PostgreSQL integration: initially 44 passed; migrated edit/read/hydration suites 55 passed; final checkpoint regression suite 25 passed.
- REST/MCP transport regression: 14 passed.
- Full deterministic repository gate: final `corepack pnpm check` passed (1,057 tests; 25/25 Turbo tasks; 1m26.157s). Includes typechecks, architecture/conventions, lint, docs, configuration, starter/local-D1 and Sandbox parity checks.
- Focused native source suite: 18 passed; cleanup verified 40 owned creations, zero residue.
- Native aggregate repetition: 48/48 passed in 10m43.903s; foundation cleanup verified 89 owned creations and DB cleanup verified 12, both with zero residue. After the final prepared-checkpoint lease adjustment, the affected actual DirectoryBackup/D1/PostgreSQL production-orchestrator case passed again (99.65 seconds overall; three owned creations, zero residue).
- AX: all 13 scenarios passed after replacing the obsolete query fixture.

Failure/recovery evidence:
- Real PostgreSQL proves repository-free authorized source operations, selection after waiting for a lease, invalid/unfinished recorded checkpoints, exact source/snapshot association and explicit prepared-source checkpoint after an unfinished attempt.
- Native Git/DirectoryBackup proves exact restore through WorkspaceManager after physical replacement with GitHub access throwing, absent remotes, retained dirty prepared source and observational reconciliation after a completed restore return is lost. Existing native integrity/cancellation/fencing proof remains intact.
- First native aggregate: foundation 41/43 passed; the unchanged template commit/promotion test hit the outer 30,000-ms test clock, and the deadline-evidence case returned timed-out/unknown correctly but `truncated: false` rather than true. Cleanup verified 89 owned creations and zero residue. Both passed unchanged in isolation (25.09 seconds overall; five owned creations, zero residue). The isolated pass does not establish a universal cause. No assertions, timeouts, worker policy or retries were weakened. The subsequent unchanged standalone aggregate passed all 48 tests (43 foundation + five PostgreSQL), with both lanes reporting zero residue. The first aggregate overlapped separately launched repository gates; this is a scheduling observation, not a proven root-cause claim.
- Earlier full gates exposed obsolete repository query/prepared-marker fixtures and the template-data scanner false positive; corrected them while retaining the behavioral assertions.

Provider/cloud/AX evidence:
- Actual native Docker/workerd/DirectoryBackup/local-R2 and real PostgreSQL exercised. Native internet remains disabled. No deployed provider/cloud recovery claim; development reset and rollout remain Task 220/193.

Docs impact:
- Updated architecture, agent-interface, configuration and testing docs for internal-only hydration, fail-closed durable state, prepared-source preservation and test/scan ownership.

Deviations from task:
- Added the narrow PostgreSQL-backed source-selection capability to keep AX independent of handwritten database query doubles; moved existing DB-backed edit/read tests to their proper integration lane.
- Corrected the bundled-template scanner false positive required to restore the deterministic gate.

Follow-ups intentionally not done:
- Task 221 provider/config/package removal, Task 226 schema baseline, Task 220 development reset/deployment and Task 193 final cloud acceptance. No runtime-plumbing simplification or production changes.
