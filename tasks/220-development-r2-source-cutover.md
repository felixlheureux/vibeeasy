# Task 220 — Reset Neon Development Database and Prove R2-Only Cutover

**Priority:** P0 — final child of Task 214  
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Depends on:** [226](226-canonical-postgres-schema-migration-baseline.md)

## Task-size gate — must pass before implementation

One environment cutover outcome:

~~~text
reset the entire Neon development PostgreSQL database to Task 226's single clean baseline,
deploy the GitHub-free architecture,
and prove fresh identity → Project → checkpoint → physical recovery end to end
~~~

This is not a data migration.

The user explicitly authorized deleting all existing **development database data**, not only GitHub/Project rows.

---

# Engineering-quality gate — mandatory before execution

## A. Final inputs

Before touching Neon, require completed reports for:

~~~text
217 — R2-native checkpoint protocol
218 — GitHub-free Project/template bootstrap
219 — internal-only source hydration
221 — GitHub backend/config/dependency removal
226 — canonical PostgreSQL schema + one fresh migration baseline
~~~

Re-read current:

~~~text
packages/db/src/schema/**
packages/db/migrations/**
packages/db/drizzle.config.ts
development deploy/infrastructure config
Neon/Hyperdrive development coordinates
tests/cloud/**
Task 193 development environment evidence
docs/local-development.md
~~~

## B. Locked reset authorization

The **entire Neon development database is disposable**.

This includes all current rows for domains such as:

~~~text
Auth users/accounts/sessions/verification/OAuth state
workspaces/admission state
Projects
templates/template activation rows where recreated by canonical bootstrap
development checkpoints
development source-backup metadata
development DB snapshot metadata
deployments
idempotency/operation records
repository/provider rows if any residue exists
other development control-plane rows in the reset database
Drizzle migration journal/history
~~~

Do not preserve Test1, existing users, sessions, workspaces or Projects.

Historical task/incident text remains in the repository; live DB rows do not.

Still excluded:

~~~text
production Neon/database
production Cloudflare resources
Workers-for-Platforms dispatch namespaces
DNS/domains
shared infrastructure objects themselves unless explicitly recreated by IaC
unrelated external GitHub repositories
historical repository/task evidence
~~~

## C. Exact target safety — mandatory

Before destructive SQL/provider action, prove the connection is the intended **development Neon database/branch**, not production or local.

Record safe identifiers such as:

~~~text
environment name = development
Neon project/branch/database identity from authoritative config/provider output
Hyperdrive development binding identity
database host/name fingerprint safe to log
current Worker target
~~~

Abort on ambiguity.

Do not write a generic remote "reset any DATABASE_URL" command.

## D. Reset model

This is a full baseline reset, not table-by-table legacy cleanup.

Preferred sequence:

~~~text
freeze development application writes / maintenance window
stop/destroy old Project compute that could keep writing
clean disposable external Project artifacts as needed
reset/recreate the development database/schema through the supported Neon/PostgreSQL mechanism
confirm old Drizzle journal is gone
apply Task 226's single committed baseline from empty
run canonical required seed/bootstrap only
deploy final development Auth/Platform/dashboard artifacts
run fresh acceptance
~~~

The exact safe mechanism may be either:

~~~text
recreate the dedicated Neon development branch/database
or
drop/recreate the application schema/database when current Neon ownership makes that safer
~~~

Choose after inspecting current infrastructure. The invariant is **empty before baseline**, not a particular SQL command.

## E. Persistent local PostgreSQL reset

Because Task 226 rewrites migration history, any persistent local `vibeeasy-postgres` database carrying the old Drizzle journal is incompatible too.

Require a one-time local reset/recreation before local dev resumes.

Do not silently run destructive local reset from ordinary `dev` startup.

Integration tests/Testcontainers already start fresh and need no persistent reset.

## F. External Project artifact cleanup

Before deleting DB ownership rows, prevent known orphan creation.

Because all pre-cutover Project data is disposable:

~~~text
stop old Project compute
delete development-only source/D1 R2 objects using exact ownership,
or wipe the verified development-only snapshot bucket contents if infrastructure proves it contains no non-development data
delete exact VibeEasy-owned legacy development GitHub Project repositories when safely attributable
remove stale preview/runtime resources owned by old Projects
~~~

If ownership is ambiguous, do not broaden deletion. Record the orphan/uncertainty and continue only if it cannot affect correctness/security of the fresh architecture.

The R2 bucket/container resource itself remains infrastructure; normally only contents are disposable.

## G. Fresh bootstrap requirement

After the reset there are no users/workspaces/Projects to reuse.

Acceptance must start from fresh current product flows:

~~~text
create/admit fresh development identity as the product requires
fresh sign-in/session
fresh workspace
fresh Project from immutable template
~~~

No test may fall back to Test1 or an old account.

---

## Goal

Recreate the development environment from the clean baseline and prove the architecture that will actually remain.

## Why now / dependency

Task 226 intentionally destroys migration-history compatibility. Resetting Neon only after the final schema/baseline exists avoids multiple destructive resets and ensures development exactly matches the repository's durable schema contract.

## Locked decisions / invariants

~~~text
- full Neon dev DB reset
- all current dev DB data disposable
- no legacy import/salvage
- no migration from old schema
- single Task-226 baseline applied to empty dev DB
- no production changes
- GitHub credentials not required by deployed application
- source durability = DirectoryBackup/R2
- D1 durability = existing R2 snapshot service
- current checkpoint pointer = PostgreSQL
- local Git remains remote-free
~~~

## Scope

Includes:

~~~text
development maintenance/freeze
old dev Project runtime/artifact cleanup
full Neon development database reset/recreation
application of clean single baseline
canonical seed/bootstrap
development deployment
fresh Auth/workspace/Project creation
fresh source+D1 checkpoint
physical cold replacement/recovery proof
local persistent-DB reset instructions
final cleanup/evidence
~~~

### Do not change

~~~text
canonical schema/migration files except emergency correction proving Task 226 was invalid
production
dispatch namespaces
new compatibility code
~~~

If Task 226's baseline is wrong, stop and fix Task 226 rather than patching Neon manually.

---

# Engineering proof obligations

## Reset proof

Prove:

~~~text
target was exactly development Neon
database/schema was empty before baseline application
old Drizzle migration journal/history is absent
single committed baseline applied successfully
post-baseline schema matches repository expectations
no old user/workspace/Project/checkpoint/repository rows survive
~~~

## Fresh product proof

From the empty-reset environment:

~~~text
fresh identity/signup/admission succeeds
fresh authenticated session succeeds
fresh workspace exists
fresh Project creation succeeds without GitHub
Project source materializes exact immutable template
local Git repo exists with no required remote
edit + D1 write
checkpoint
source backup ready + exact R2 object
DB snapshot ready + exact R2 object
PostgreSQL current pointer pairs them
physical Sandbox compute destroy
re-ensure same fresh Project
exact DirectoryBackup source restore
exact D1 restore
expected Git HEAD + clean status
git status/log/diff work
source read/edit/exec works
semantic query works
preview/build works
~~~

The deployed application/config must have no Project-source GitHub credential requirement.

## Database consumer proof

After reset:

~~~text
Auth
Platform
dashboard/BFF
cloud test fixtures
~~~

must all operate against the new baseline without schema-compatibility errors.

---

# Implementation playbook

## Milestone 1 — preflight, freeze and disposable-state cleanup

Verify exact Neon development target.

Freeze development writes.

Stop old Project compute and clean disposable external artifacts before their ownership rows disappear.

Record only bounded IDs/counts, never secrets/source bodies.

### Gate

Do not reset Neon until the target identity and writer freeze are proven.

## Milestone 2 — full Neon reset and baseline application

Reset/recreate the exact development DB/schema.

Apply only the single committed Task-226 baseline:

~~~bash
DATABASE_URL=<verified-development-neon-url> corepack pnpm db:migrate
~~~

Use the actual secret injection/config owner; do not paste credentials into logs/task report.

Run canonical initialization/seed steps required by current Auth/template/product code.

Verify the database has the expected fresh schema and no old rows.

Also document/reset persistent local PostgreSQL with old migration history.

### Gate

Fresh Auth/Platform startup must work before recovery acceptance.

## Milestone 3 — deploy and prove fresh R2-only recovery

Deploy the final development artifacts/config.

Create a completely fresh identity/workspace/Project.

Run source+D1 checkpoint and physical replacement recovery.

Make any GitHub Project-source access fail loudly or prove the final deployed config contains no such coordinates.

Cleanup owned acceptance resources after evidence is captured; the fresh reset itself is intentional permanent development state.

---

# Failure / recovery cases

~~~text
target identity ambiguous
→ stop before destructive action

writers cannot be frozen / old compute remains active
→ stop before DB reset

external artifact cleanup partially fails
→ reconcile exact ownership; do not bucket/account-wide guess

Neon reset commits but response is lost
→ inspect exact database/schema state before retry

baseline migration fails on empty Neon
→ stop; fix Task 226, do not apply ad-hoc SQL

canonical seed/bootstrap fails
→ stop; DB may remain empty/reset but do not deploy half-working app

deployment partially applies
→ preserve version/resource evidence and forward-fix

fresh recovery fails
→ keep diagnostics; no fallback to legacy GitHub/data
~~~

# Tests / verification

Before destructive reset:

~~~bash
corepack pnpm check
corepack pnpm test:native
~~~

After reset/deploy:

~~~text
development Auth/signup/session smoke
fresh Project creation
fresh checkpoint
physical source+D1 recovery
semantic/build/preview
full cloud acceptance relevant to Task 193 handoff
~~~

A skipped cloud recovery suite is not a pass.

# Documentation impact

Update current docs to state:

~~~text
pre-release migration history was intentionally rebased
development Neon was fully reset
old dev identities/Projects are not preserved
persistent local DBs with the old journal require one reset
all post-cutover Projects use internal DirectoryBackup/template hydration
~~~

Historical task evidence remains unchanged.

# Acceptance criteria

- [ ] exact development Neon target is proven before deletion;
- [ ] all existing development DB data is intentionally reset;
- [ ] old Drizzle journal/history is gone;
- [ ] Task 226's single baseline applies successfully from empty;
- [ ] no old dev user/workspace/Project/checkpoint/repository rows survive;
- [ ] persistent local DB reset requirement is handled/documented;
- [ ] fresh identity/workspace/Project works;
- [ ] fresh Project creation provisions no GitHub repository;
- [ ] fresh checkpoint stores source in DirectoryBackup/R2 and D1 in R2;
- [ ] physical replacement restores exact source+D1;
- [ ] local Git works without a required remote;
- [ ] deployed application needs no GitHub Project-source credentials;
- [ ] production/dispatch remain untouched;
- [ ] parent Task 214 can close after this task.

# Stop condition

Stop when the clean development database and deployed application prove the final architecture end to end.

Do not broaden into production migration.

# Non-goals

~~~text
no data preservation
no old-schema upgrade
no legacy user/account retention
no production reset
no GitHub import/export/sync
no generic remote DB-reset CLI
~~~

# Completion report

Use the full template completion report and include:

~~~text
verified development DB identity:
reset mechanism:
old-data disposition:
external artifact cleanup:
baseline migration identity:
fresh identity/workspace/Project:
source backup/checkpoint/DB snapshot evidence:
physical replacement evidence:
deployed GitHub-config absence:
local DB reset handling:
tests:
production/dispatch unchanged:
~~~
