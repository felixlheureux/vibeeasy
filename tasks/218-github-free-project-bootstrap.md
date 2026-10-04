# Task 218 — GitHub-Free Template Bootstrap and Project Creation

**Status:** Complete — 2026-10-04.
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

- [x] new Project creation needs PostgreSQL only;
- [x] new Project bootstrap needs no GitHub/network;
- [x] immutable selected template version is preserved;
- [x] local Git repo/branch/clean worktree exists after bootstrap;
- [x] no remote is required;
- [x] interrupted bootstrap is safe;
- [x] existing admission/idempotency/quota behavior remains correct;
- [x] focused integration/native tests and full check pass.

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


## Completion evidence — 2026-10-04

Implemented:
- Project creation completes in PostgreSQL admission, with no repository provisioner argument, GitHub construction/call, or new `repositories` row. REST/MCP keep the same canonical create contract.
- Immutable starter v1 source is retained in the Projects-owned bundled registry. The catalog stores its content-addressed `source_ref`; the registry binds its exact version ID, complete file manifest and fixed initial Git SHA. Unknown/mismatched sources fail closed before new admission.
- Template materialization uses reserved runtime staging, local Git on `vibeeasy/dev`, fixed author/committer identity/date, exact initial-SHA verification, a clean worktree and no remote. No-clobber promotion preserves even an empty target appearing concurrently. Prepared state records template provenance.
- Mutable checkpoint eligibility is refreshed under the acquired Project lease. Cold source with a recorded checkpoint fails closed instead of rebuilding from a template. Legacy repository hydration remains separately owned by Task 219.

Engineering evidence:
- Authoritative path reused: ProjectsService transactional Workspace admission, HeadlessIdeService authorization/coordination, WorkspaceManager preparation and native SandboxIo command/file supervision.
- Invariants/atomicity/concurrency model: PostgreSQL Workspace admission lock and unique slug retain quota/convergence semantics; source staging/promotion and prepared-state writes hold the existing Project lease. A waiting caller rechecks checkpoint truth before compute. Unknown native work retains existing fencing; this task adds no mutation retry loop.
- Config/constant ownership: source descriptors and manifests are catalog/build artifacts, not environment variables. Fixed initial identity/date and staging location are correctness constants. Git timing/output/headroom reuse the existing runtime policy; the initialization marker has one owner in local Git.
- Applicable contract/developer rules and proof: public schemas and redaction remain canonical, template identities stay internal, real PostgreSQL proves admission/constraints, native offline compute proves local Git and no-clobber semantics.
- Shortcuts explicitly avoided: no repository provider in creation, no current-starter lookup for historical versions, no R2 template publishing service, no destructive Project-root recovery, no timeout increases, no GitHub fallback for new bootstrap.

Research:
- Checked the pinned Sandbox 1.0.0 package/shim, Node 24.21.0 image, pnpm 12.5.1 and existing guarded native file/command types.
- Checked [current Files API](https://developers.cloudflare.com/sandbox/reference/files/), [Sandbox reference](https://developers.cloudflare.com/sandbox/reference/) and [September 30 stable 1.0 release](https://developers.cloudflare.com/changelog/post/2026-09-30-sandbox-sdk-1-0/). Skill examples predate stable 1.0, so implementation retains the actual pinned native argv/process model and finite deadline supervision.
- Checked [Git initialization](https://git-scm.com/docs/git-init), [Git commits](https://git-scm.com/docs/git-commit) and [GNU mv](https://www.gnu.org/s/coreutils/manual/html_node/mv-invocation.html). Native proof verifies the fixed initial SHA and confirms no-clobber can skip with successful exit, so promotion also requires staging absence.

Tests:
- Focused initial PostgreSQL creation/admission/lifecycle/hydration/MCP: 70/70 passed across five files. After the lease refinement, Projects/hydration passed 28/28, including the new waiting-caller checkpoint race; admission passed 10/10 and migration passed 1/1.
- Focused final registry/Git/workspace unit tests: 50/50 passed across three files.
- Final `corepack pnpm check`: 25/25 tasks passed, 1,040 Vitest tests across 124 files, including PostgreSQL, direct workerd, local D1, typechecks, builds, architecture, lint, docs, configuration and Sandbox parity checks. Caches disabled. No new retry or timeout policy.
- `corepack pnpm eval:ax`: 13/13 passed, zero unsafe retries.
- Native offline template bootstrap: 4/4 passed with the actual image `sha256:3af1bd4755793657b74fc0ddd756838def0cb475b30bc437aaaa23934df10c7a`; nine owned fixture creations cleaned with zero residue. Other native cases were filtered out, not claimed as aggregate acceptance.

Failure/recovery evidence:
- PostgreSQL proves concurrent keyed/natural intent convergence, capacity admission races, rollback on persistence failure, replay of discarded committed responses, immutable selected versions after activation/deactivation, and missing-source rejection without provider access.
- The waiting template caller is paused before lease acquisition while a real PostgreSQL checkpoint completes; after acquisition the runtime receives `bootstrapAllowed: false`.
- Native proof covers interrupted staging and explicit retry, deterministic exact initial source, clean branch/no remote, existing unsaved source preservation, a target appearing before promotion, unknown commit completion without automatic replay, and inspection/recovery after a lost successful promotion response. Fault injection occurs at owned native ports with known settled fixture commands; it does not weaken real coordinator unknown-work fencing.
- First broad check failed only on the stale migration count (11 versus new 12); corrected count plus source descriptor assertions passed narrowly and in the final full check.
- A refined native run overlapping the full check hit the unchanged ten-second `readFile` deadline while reading the preserved target. Cleanup verified zero residue. The exact case passed unchanged in isolation (11.4-second whole case), and the final focused native suite passed at unchanged bounds. This establishes successful isolated/local acceptance, not a universal contention/root-cause claim. The same earlier run exposed a test expecting `execution.outcome_unknown` where completed-response validation correctly returns `workspace.outcome_unknown`; expectations were corrected, preserving product semantics.

Provider/cloud/AX evidence:
- Native Docker/workerd executed with internet disabled. No hosted provider or cloud suite and no deployment were performed; those are not required for PostgreSQL-only admission and offline materialization. Full DirectoryBackup cold recovery remains Task 219/220 and final Task 193 acceptance.
- Deterministic AX passed; no hosted model/client acceptance is claimed.

Docs impact:
- Updated architecture, agent interface, code architecture, configuration, local development, testing, application standard and docs index to distinguish immutable offline bootstrap from retained legacy hydration and checkpoint recovery. Queue and parent sequencing now identify Task 219 as next.

Deviations from task:
- None in scope. **Legacy nullable `sourceRepository`/`source_repository` remains temporarily**, unused by new creation. It and repository schema are removed by the queued GitHub/schema cleanup, without a legacy importer.

Follow-ups intentionally not done:
- Task 219 source-backup hydration; Task 221 GitHub/backend/config/dependency removal; Task 226 schema baseline; Task 220 development reset/deploy; Task 193 final cloud acceptance. No parent completion or production change.
