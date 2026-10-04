# Task 220 — Migrate Development Projects to Internal R2 Source Truth

**Priority:** P0  
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Depends on:** [219](219-r2-source-hydration-migration.md)

## Task-size gate — must pass before implementation

One environment migration outcome:

~~~text
every retained development Project has a verified internal R2 source checkpoint
and shared development uses internal checkpoint/template hydration as the normal path
before GitHub code/config is removed
~~~

Do not perform the final source-code/config/schema deletion here; Task 221 owns that.

---

# Engineering-quality gate — mandatory before execution

## A. Current authoritative path

Read:

~~~text
Task 214 architecture
Tasks 215–219 completion reports
Task 193 current development inventory/cutover evidence
apps/platform/src/ide/service.ts
apps/platform/src/ide/development-checkpoints.ts
development source backup metadata/provider seam
development DB snapshot service
legacy migration helper from Task 219
tests/cloud/**
development deploy/infrastructure scripts
~~~

## B. Known-good operational pattern

Reuse Task 193's development-only safety model:

~~~text
typed preflight
exact environment/account/Worker/binding identity
owned test Projects
maintenance/freeze only if needed
diagnostics before cleanup
exact R2 object verification
PostgreSQL ownership receipts
no production or dispatch changes
~~~

## C. State/race/retry model

For every retained development Project classify source before mutation.

Priority order is locked:

~~~text
1. ready internal source-backup checkpoint exists
   → verify it; no GitHub

2. no ready internal source checkpoint, but active workspace contains source
   → preserve that workspace
   → checkpoint it through the R2-native protocol

3. no ready internal checkpoint and no usable active workspace, but legacy repository exists
   → one-time legacy import
   → immediately create/verify internal checkpoint

4. no safe source
   → migration blocker; stop
~~~

Do not choose source by timestamp.

Migration completes only when PostgreSQL current checkpoint references a ready source backup and exact R2 object verification succeeds.

## D. Trust/data boundary

No source bodies in migration logs.

Allowed evidence:

~~~text
Project IDs
checkpoint ID
source backup ID
artifact SHA-256/size
Git commit SHA
DB snapshot ID
R2 object presence/integrity
runtime generation
~~~

Legacy GitHub identity remains private and temporary.

## E. External guarantees

Use the DirectoryBackup/R2 guarantees established in Tasks 215–219.

GitHub availability is relevant only to the one-time importer for a legacy Project with no safer source.

## F. Configuration

No new migration env toggle.

Migration status is durable state, not configuration.

## G. Applicable rules

~~~text
local/cloud startup
→ exact development target, explicit preflight, no fallback

durable state
→ PostgreSQL current checkpoint + R2 verification

cleanup
→ owned synthetic resources only
~~~

---

## Goal

Migrate every retained development Project to verified R2-native source+D1 checkpoint truth and prove normal cold hydration no longer needs GitHub before final provider removal.

## Why now / dependency

Task 221 cannot safely remove GitHub metadata/config while retained Projects still rely on GitHub for recovery.

## Current implementation / starting map

Re-read the actual development DB and native runtime. Do not assume Test1 is the only retained Project if newer work created others.

## Locked decisions / invariants

~~~text
- no production changes
- no dispatch namespace changes
- preserve retained Projects
- active workspace source outranks legacy remote import
- successful migration requires verified current internal checkpoint
- source + DB pair is independently verified
- legacy repository remains until Task 221 cleanup decision
- no broad R2 sweep
- no repeated legacy migration after internal checkpoint exists
~~~

## Scope

Includes:

~~~text
development inventory
migration of retained Projects
controlled dev deployment if Tasks 215–219 require it
R2/checkpoint verification
cold physical replacement proof
owned synthetic cleanup
migration evidence/docs
~~~

Any migration command must call existing service paths, not direct DB/R2 shortcuts.

Do not change final GitHub package/config/schema cleanup here.

---

# Engineering proof obligations

For every retained Project prove:

~~~text
current internal checkpoint exists
source backup ready
source R2 object exact
DB snapshot ready when required by checkpoint contract
DB R2 object exact
expected Git commit is verified after restoring the recorded DirectoryBackup source backup
~~~

For owned synthetic proof:

~~~text
checkpoint source
physically destroy compute
make legacy GitHub seam throw if invoked
re-ensure
exact source + D1 restore
git status clean
git log works
no origin required
preview/build works
~~~

A migrated legacy Project's next cold hydration must not call the legacy provider.

---

# Implementation playbook

## Milestone 1 — read-only inventory and plan

Record:

~~~text
Project
current internal checkpoint?
active workspace?
legacy repository?
chosen source
data disposition
~~~

Stop on ambiguity.

## Milestone 2 — migrate retained Projects

Freeze affected writes only as needed.

Migrate one Project at a time using the locked priority.

After each, independently verify DB + R2 before continuing.

## Milestone 3 — R2-only cold development proof

On owned synthetic Project and safe retained smoke:

~~~text
destroy physical compute
rehydrate internally
restore D1
read/edit/exec
semantic
preview
~~~

Fixture must fail if legacy GitHub adapter is used.

---

# Failure / recovery cases

~~~text
active workspace source uncertain
internal checkpoint finalization response lost
R2 source verify fails
DB snapshot verify fails
legacy clone unknown
legacy remote differs from active workspace
partial development deploy
cold restore fails after migration
cleanup fails
~~~

Never delete legacy source/config merely because migration started.

# Tests / verification

Before cloud:

~~~bash
corepack pnpm check
corepack pnpm test:native
~~~

Cloud proof is required and must use owned Projects.

# Documentation impact

Update active architecture docs to state development data is internally migrated while final GitHub cleanup remains Task 221.

# Acceptance criteria

- [ ] exact retained Project inventory is recorded;
- [ ] every retained Project has verified current internal source backup checkpoint;
- [ ] active workspace source is never overwritten by legacy import;
- [ ] owned cold physical replacement restores exact source+D1 from R2;
- [ ] normal post-migration hydration does not invoke GitHub;
- [ ] local Git works after recovery with no required remote;
- [ ] owned synthetic resources are cleaned by receipt;
- [ ] production/dispatch remain untouched;
- [ ] Task 221 is unblocked only after all retained Projects verify internal durability.

# Stop condition

Stop when development data is safe for GitHub backend removal.

# Non-goals

~~~text
no GitHub code/config/schema deletion
no production migration
no GitHub sync/export
no retention GC
~~~

# Completion report

Use the full template completion report and include the retained Project migration table and exact source-selection reason for every retained Project.
