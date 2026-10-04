# Task 220 — Reset Development Project State and Prove R2-Only Cutover

**Priority:** P0  
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Depends on:** [219](219-r2-source-hydration-migration.md)

## Task-size gate — must pass before implementation

One environment cutover outcome:

~~~text
delete pre-cutover development Project-domain state,
deploy the internal-only source architecture,
create fresh owned Projects,
and prove source + D1 cold recovery from R2/PostgreSQL with GitHub unused
~~~

This is **not** a legacy data migration task.

The user explicitly authorized discarding old development Projects/source/checkpoints because the product is still in development. Do not spend implementation time preserving or importing them.

Do not perform final GitHub code/config/schema/package deletion here; Task 221 owns that after the clean cutover proves the replacement path.

---

# Engineering-quality gate — mandatory before execution

## A. Current authoritative path

Read:

~~~text
Task 214 architecture
Tasks 215–219 completion reports
Task 193 development environment/cutover evidence
apps/platform/src/ide/service.ts
apps/platform/src/ide/development-checkpoints.ts
development source backup metadata/provider seam
development DB snapshot service
tests/cloud/**
development deploy/infrastructure scripts
Project/runtime cleanup owners
~~~

No legacy migration helper should exist after Task 219.

## B. Locked reset authorization

The following **development Project-domain state is disposable** for this cutover:

~~~text
Project rows and Project-scoped ownership/state
development checkpoint rows/current pointers
development source-backup metadata and owned R2 source objects
development D1 snapshot metadata and owned R2 snapshot objects
ProjectSandbox runtime/DO state for those Projects
Project preview/runtime resources owned by those Projects
legacy GitHub repositories created solely for those development Projects
repository rows/source-provider identity owned solely by those Projects
~~~

Deletion must still be scoped and attributable. "Disposable" does not mean "bucket-wide/account-wide delete."

Explicitly out of scope unless a concrete schema dependency requires a reviewed change:

~~~text
production
Workers-for-Platforms dispatch namespaces
unrelated Auth users/sessions/clients
unrelated workspaces/account identity
shared Hyperdrive/R2 buckets themselves
ProjectCoordinator/BrowserQuotaLedger infrastructure classes
domains/DNS
unrelated GitHub repositories
historical task/evidence text
~~~

Historical Test1 incident evidence may remain in docs/logs. The actual Test1 Project/repository/checkpoint/runtime data is no longer required to survive this cutover.

## C. Known-good operational pattern

Reuse Task 193's development-only safety model:

~~~text
typed preflight
exact environment/account/Worker/binding identity
development maintenance/freeze if needed
owned-resource inventory before deletion
provider/DB deletion by exact ownership
canonical schema replay if reset is used
fresh synthetic Project creation after cutover
independent R2 object verification
no production or dispatch changes
~~~

## D. Reset / race model

Before deletion:

~~~text
freeze affected development Project mutations
verify no unsettled checkpoint/source-backup operation is still running
record exact Project-domain resource inventory
stop/destroy owned Project compute
~~~

Then remove old Project-domain state through authoritative owners.

After reset:

~~~text
database/schema state is internally consistent
no stale current checkpoint points at deleted R2 objects
no orphaned exact-owned Project source/snapshot objects intentionally remain
no old Project runtime can continue writing
new Projects use GitHub-free bootstrap
new checkpoints use DirectoryBackup + D1 snapshot
cold hydration uses internal checkpoint/template only
~~~

Do not migrate old Project contents first.

## E. Trust / data boundary

No source bodies, secrets, private keys or signed URLs in reset logs.

Allowed evidence:

~~~text
internal/public Project IDs
checkpoint/source-backup/snapshot IDs
R2 keys or bounded prefixes where already safe internal diagnostics permit
artifact SHA-256/size
Git commit SHA for fresh proof Project
runtime generation
provider repository numeric/name identity for exact owned deletion
~~~

## F. External guarantees

Use DirectoryBackup/R2 guarantees established by Tasks 215–219.

GitHub availability must not be needed for the fresh architecture proof. Legacy GitHub APIs may be used only if required to delete exact VibeEasy-owned old development repositories; deletion is cleanup, not source recovery.

## G. Configuration

No migration toggles, compatibility flags or fallback modes.

The cutover should leave one development behavior, not old/new modes.

---

## Goal

Establish a clean development environment containing only the new R2-native Project source model and prove it works from fresh Project creation through physical cold recovery.

## Why now / dependency

After Task 219, the code has no reason to understand pre-cutover source state. Resetting development Project-domain data is faster and safer than building a temporary importer that Task 221 would immediately delete.

Task 221 can then remove GitHub backend/config/schema dependencies without any retained-Project compatibility precondition.

## Locked decisions / invariants

~~~text
- no production changes
- no dispatch namespace changes
- old development Projects do not need preservation
- no legacy GitHub import
- no active-workspace salvage algorithm
- no per-Project source-selection migration
- old Test1 runtime/source/checkpoint/repository data may be deleted
- unrelated Auth/account/shared infrastructure is preserved
- fresh proof must use the same public/application paths real Projects use
- successful cold proof requires exact source + D1 restore
- local Git remains real and requires no remote
~~~

## Scope

Includes:

~~~text
read-only pre-reset inventory
development Project-domain freeze/reset
exact owned legacy Project resource cleanup
controlled development deployment if required
fresh Project creation
fresh R2-native checkpoint
physical cold replacement/recovery proof
owned synthetic cleanup
docs/evidence
~~~

Do not implement source compatibility code.

Do not perform final GitHub package/config/schema deletion here.

---

# Engineering proof obligations

## Reset correctness

Prove:

~~~text
no old Project mutation remains active at reset
deleted PostgreSQL pointers do not reference supposedly-live old artifacts
exact-owned Project compute is stopped/deleted
exact-owned source/snapshot R2 artifacts are removed or deliberately retained with an explicit reason
unrelated account/Auth/shared infrastructure remains intact
~~~

## Fresh architecture proof

On a new owned Project created **after** reset:

~~~text
create from exact immutable template
edit source
exercise supported D1 data
checkpoint
verify ready source backup metadata + exact R2 object
verify ready DB snapshot metadata + exact R2 object
physically destroy compute
re-ensure same fresh Project
restore exact DirectoryBackup source
restore exact D1 snapshot
verify expected local Git HEAD + clean status
verify git log/status/diff tooling works
prove no Git remote is required
run real source read/edit/exec
run semantics
run preview/build
~~~

The proof must fail if any GitHub source/provider path is invoked.

---

# Implementation playbook

## Milestone 1 — inventory and freeze

Record only what is needed for safe deletion:

~~~text
development Project IDs
Project-owned runtime/preview resources
checkpoint/source-backup/snapshot rows
exact owned R2 objects/prefixes
legacy repository rows/provider repos
unsettled operations
~~~

Do **not** classify which source copy is "best." Nothing is being migrated.

Freeze Project mutations and stop old Project compute before destructive cleanup.

## Milestone 2 — clean development Project-domain reset

Delete/reset the authorized old Project-domain state through existing ownership seams or a narrow reviewed reset script.

If pre-release schema history needs regeneration, replay the canonical schema against the explicitly selected development database.

Reconcile exact owned GitHub/R2/runtime resources so the reset does not leave known orphans.

Do not delete unrelated users/workspaces simply because their Projects are removed.

### Validate before continuing

The development environment must show:

~~~text
zero pre-cutover Projects/checkpoints requiring compatibility
no active old Project compute
no stale current checkpoint pointers
new schema/config ready for fresh creation
~~~

## Milestone 3 — deploy and prove fresh R2-only recovery

Create fresh owned Projects only after the reset/deployment.

Run the full source+D1 checkpoint and physical replacement journey above.

Use a test seam/configuration that makes any GitHub source access fail loudly.

Clean only the fresh synthetic proof resources after evidence is recorded.

---

# Failure / recovery cases

~~~text
unsettled checkpoint detected before reset
old Project compute cannot be stopped
exact-owned R2 cleanup partially fails
legacy repository deletion outcome unknown
development deploy partially applies
fresh checkpoint source backup fails
fresh D1 snapshot fails
cold restore fails
cleanup fails
~~~

For pre-reset cleanup uncertainty, inspect/reconcile exact ownership before retrying deletion.

For fresh product failures, preserve diagnostics and fail the cutover proof. Do not reintroduce legacy fallback.

# Tests / verification

Before cloud reset/deploy:

~~~bash
corepack pnpm check
corepack pnpm test:native
~~~

Cloud proof is required against the exact development target and must use fresh owned Projects created after reset.

A skipped or provider-blocked recovery suite is not a pass.

# Documentation impact

Update active architecture/operations docs to state:

~~~text
development was intentionally clean-reset during the pre-release GitHub removal
there is no backward-compatible Project import path
all Projects after cutover use internal DirectoryBackup/template hydration
~~~

Historical task/incident records remain historical; they do not require preserving the old Project data.

# Acceptance criteria

- [ ] pre-reset development Project-domain inventory is recorded for deletion safety;
- [ ] old development Projects/checkpoints/source state are intentionally removed rather than migrated;
- [ ] no legacy importer or compatibility mode is used;
- [ ] unrelated Auth/account/shared infrastructure remains intact;
- [ ] a fresh post-reset Project is created without GitHub provisioning;
- [ ] fresh checkpoint persists source via DirectoryBackup/R2 and D1 via the existing R2 snapshot service;
- [ ] owned physical replacement restores exact source+D1 from R2/PostgreSQL;
- [ ] normal hydration invokes no GitHub source/provider path;
- [ ] local Git works after recovery with no required remote;
- [ ] production/dispatch remain untouched;
- [ ] Task 221 is unblocked with no retained-Project migration prerequisite.

# Stop condition

Stop when development is cleanly cut over and a fresh Project proves R2-native cold recovery.

Do not continue into Task 221's provider/config/schema/package deletion.

# Non-goals

~~~text
no legacy Project migration
no source salvage
no GitHub import
no production migration
no GitHub sync/export
no generic account-wide cleanup
~~~

# Completion report

Use the full template completion report and include:

~~~text
reset scope
resources deliberately deleted
resources explicitly preserved
fresh Project ID
fresh source backup/checkpoint/snapshot identities
physical replacement evidence
proof GitHub source access was absent
cleanup outcome
~~~
