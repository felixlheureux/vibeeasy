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

- [x] exact development Neon target is proven before deletion;
- [x] all existing development DB data is intentionally reset;
- [x] old Drizzle journal/history is gone;
- [x] Task 226's single baseline applies successfully from empty;
- [x] no old dev user/workspace/Project/checkpoint/repository rows survive;
- [x] persistent local DB reset requirement is handled/documented;
- [x] fresh identity/workspace/Project works;
- [x] fresh Project creation provisions no GitHub repository;
- [x] fresh checkpoint stores source in DirectoryBackup/R2 and D1 in R2;
- [x] physical replacement restores exact source+D1;
- [x] local Git works without a required remote;
- [x] deployed application needs no GitHub Project-source credentials;
- [x] production/dispatch remain untouched;
- [x] parent Task 214 can close after this task.

# Stop condition

Stop when the clean development database and deployed application prove the final architecture end to end.

Do not broaden into production migration.

# Execution evidence — 2026-10-04 (completed)

Implemented:

- Fully reset the verified Neon **development** database and its old Drizzle journal, then applied the single committed baseline. All previous development identities, sessions, workspaces and Projects were deliberately discarded. Reset the persistent local development PostgreSQL database separately.
- Published development Auth, Platform, native Sandbox and dashboard artifacts from release `4ef2ac53b9e0a281933abcf4333d9672a2273c91`. Removed the live legacy `GITHUB_APP_PRIVATE_KEY_PKCS8` binding; inspected the final Platform version for absence of every `GITHUB_` binding and production dispatch bindings.
- Updated active architecture/configuration/local-development/testing documentation. Fresh lifecycle, Git recovery and all three same-Project source+D1 physical recovery cycles passed; evidence and historical failures are recorded below.
- At the user's explicit request, recreated their account from the ignored `vibeeasy-development-account.txt` in both local and development after verifying it and its admission were absent. Used canonical `createBetaAdmission` and dashboard signup/sign-in; verified one personal workspace, authenticated identity/Project listing and sign-out. Retained the recorded credentials without logging them; updated only the account file's verification note. These are new accounts, not preserved pre-reset identities.
- Corrected checkpoint error normalization through the existing workspace path: rejected dev-role inspection and semantic-role stop now preserve `workspace.outcome_unknown` rather than becoming `internal.unexpected`; tests prove no commit/hydration or repeated stop follows uncertainty. Added bounded failure-only process diagnostics and restored Git log/diff proof to the existing cloud recovery test. The Git fixture now records identity/workspace ownership before OAuth and reuses its owned PostgreSQL client.

Engineering evidence:

- authoritative path reused: canonical Drizzle schema/baseline and migration implementation; existing development artifact/config/secret projection; private loopback operator calling `WorkspaceOperations.destroyWorkspaceCompute`; fresh hosted Better Auth/OAuth/MCP and existing receipt-owned cloud fixtures. No public reset or operator endpoint was introduced.
- invariants/atomicity/concurrency model: verified development coordinates before mutation; held a development DB connection while a second connection to the same endpoint's `postgres` database disabled new `neondb` connections and terminated other client backends. Retired exact old Project compute before deleting ownership. Transactionally dropped/recreated `public` and `drizzle`, proved zero application tables and absent old journal, migrated, and verified schema/constraints plus bootstrap-only rows. Connections remained disabled through publication and reopened afterward. No database transaction spanned provider calls.
- config/constant ownership: canonical development OpenTofu outputs, deployment configs and secret projection retained; no timeout, retry, provider coordinate or resource allocation changes. Namespace/Hyperdrive/R2 identities were inspected before and after publication.
- applicable contract/frontend/developer rules and proof: existing public shared contracts and ownership checks unchanged; cloud consumers use fresh identities and canonical OAuth/REST/MCP/BFF paths. Hosted Auth boundary and dashboard signup/login/logout passed against the new baseline. Explicit local reset instructions are separate from ordinary startup.
- shortcuts explicitly avoided: no legacy import, GitHub fallback, partial table cleanup, ad-hoc baseline patch, public reset API, bucket/account sweep, production deployment, timeout increase, automatic checkpoint replay or weakened acceptance assertion.

Target and reset evidence:

| Coordinate | Verified development identity |
| --- | --- |
| Neon project | `morning-king-41483545` (`vibeeasy-development`) |
| Neon branch | `br-little-lake-auo2vfys` (`main`) |
| Endpoint | `ep-steep-wind-au0fh6mu` |
| Host / database | `ep-steep-wind-au0fh6mu.c-10.us-east-1.aws.neon.tech` / `neondb` |
| Hyperdrive | `eff3c3328b12413b9efafdf1ee226aea` |
| Native application / namespace | `ed09350c2a0940cf8ac2bff08bdb472a` |
| Project coordination namespace | `04b1d0f22e3e46cc892d54193cca0e39` |
| Browser quota namespace | `0d18c4b8db8047f1844b95e64528f098` |
| Source + D1 R2 bucket | `snapshots-dev` (resource retained) |

Before reset there was one historical Project, `01a0fed7-ccf2-7cf7-b786-6d2fc5482975`, and no recorded snapshot artifacts or unsettled checkpoints. Exact compute retirement completed; native application active/assigned/starting counts were zero. The exact legacy repository `vibeeasy/project-01a0fed7-ccf2-7cf7-b786-6d2fc5482975` (recorded provider ID `1402436333`) returned GitHub HTTP 404 with the operator credential. This does **not** prove deletion: inaccessible private repository versus prior deletion remains uncertain. No broader deletion was attempted. That possible orphan has no access/dependency in the fresh architecture. No R2 sweep was justified by the empty recorded artifact set.

After migration: 24 canonical public tables, matching declared columns/nullability/indexes/foreign keys/checks/unique constraints; only the required one template and one immutable template-version bootstrap row were present, all other tables empty. The new journal contains only `0000_silent_jubilee.sql`, hash `c2989c8a9a503f5ddac22ff50a3954d277d6c0a0678dfbd311794752f6a6582e`, timestamp `1791135714989`. Independent hosted inspection confirmed the same baseline and absence of the old Project.

Persistent local target was the exact Unix-context Docker Compose `docker` / `postgres` container `vibeeasy-postgres`, database `vibeeasy-postgres` on fixed local port 5432. Its nine-entry journal was removed and replaced by the same single baseline. No startup command silently resets data.

| Published Worker | Final live version |
| --- | --- |
| `auth-dev` | `05e445e9-2cb5-43c2-8518-04a5ba9caf58` |
| `api-dev` | `2625e0cc-4547-4055-bb2f-a956b15199e4` |
| `sandbox-dev` | `628eab04-40ab-4539-ab7e-4cb389f9e267` |
| `dash-dev` | `ac721a11-caca-48e4-b7ec-beb281ab079d` |

Image digest: `sha256:44d70d646d1c588f53914dba8d73d6910073e699a5d309901ecddfe68e16e276`. Each Worker has one 100% live version. Auth and Platform `/ready` report the exact release above, development environment and contract version 1. Production, dispatch, DNS and shared resource identities were unchanged.

After the user-requested final reproduction passed, the tested error-normalization forward fix was published once to `api-dev` version **`18e81a0e-6cfe-4d8a-b6db-c0d16a4e9f71`**. Native image digest stayed identical (existing image, no push). Prepared minified Platform bundle SHA-256: `8fa759a196e04ccc0ad68333d11c4363e57f0a5f6d00c723d3953d75080c4a52`; release metadata retains the base Git SHA above plus this working-tree correction. Independent post-publication inspection verified one 100% version, ready Auth/Platform, unchanged baseline/namespaces/bucket, absent old Project, zero acceptance Projects and no GitHub/dispatch bindings. No database reset/replay or Auth/dashboard redeployment occurred in the forward fix. Physical checkpoint recovery tests passed against this final version.

Research:

- PostgreSQL official [DROP SCHEMA](https://www.postgresql.org/docs/current/sql-dropschema.html) and [ALTER DATABASE](https://www.postgresql.org/docs/current/sql-alterdatabase.html): transactional schema recreation and connection-admission freeze; the maintenance connection uses `postgres` because a database cannot disable connections to itself. The first attempt rejected that operation before any mutation; the corrected mechanism is explicitly scoped to the verified development endpoint.
- Current official [Wrangler commands](https://developers.cloudflare.com/workers/wrangler/commands/) and pinned CLI source: build/deploy canonical generated configs and project secrets without logging values; publication is inspected by live version, never blindly repeated.
- Official [Containers API](https://developers.cloudflare.com/api/resources/containers/) and pinned native lifecycle code: exact Project compute retirement through the owned runtime boundary and application-instance inspection, retaining shared namespaces.
- Official [DirectoryBackup documentation](https://developers.cloudflare.com/sandbox/guides/directory-backups/) and pinned `@cloudflare/sandbox` 1.0.0 implementation: retain immutable provider backup records and existing checkpoint/current-pair verification. No SDK upgrade or custom archiver added.

Tests:

- Pre-reset `corepack pnpm check`: passed, 25/25 tasks and 1,031 tests. First sandboxed invocation failed on workerd bind/log permissions; approved rerun passed.
- Pre-reset `corepack pnpm test:native`: passed, 47 tests (5 real-PostgreSQL fencing + 42 foundation), 2/2 tasks; all 12 DB-lane and 87 foundation-lane owned creations cleaned with zero residue. Image `sha256:3af1bd4755793657b74fc0ddd756838def0cb475b30bc437aaaa23934df10c7a`.
- Hosted Auth boundary and dashboard session tests: passed, 2 tests / 2 files, fresh signup/admission/session/OAuth/REST/MCP/BFF, login/logout and cookie boundaries.
- `corepack pnpm docs:check` and `git diff --check`: passed after documentation changes and final report/queue closure.
- Post-fix focused workspace/process/identity tests passed **56/56**. Full deterministic gate passed **25/25 tasks, 1,033 tests**, 1m13.665s; focused cloud TypeScript/Biome checks passed after final diagnostic/Git-fixture edits.
- Final explicit cloud results: lifecycle **1 test / two fresh journeys passed**, Git recovery **1 test passed**, D1 recovery **1 test / three same-Project physical replacements passed**. Earlier failed invocations remain recorded below.

Failure/recovery evidence:

- Initial cloud lifecycle run `cloud-7d806754`, Project `prj_01m441qxqqfg3937wcrxc26w3t`, passed fresh identity/Project/template startup, preview, physical template replacement, semantic cold/restart and shipped identity-race seam. Failed checkpoint quiesce after 3,368 ms with `internal.unexpected`, `inspect_first`, error `7d6620d7-3de2-439b-9aa3-b1defcde4cf3`; provider telemetry preserved `Native supervision failed (role_identity_unknown)`, operation `06d1f8ac-d073-4474-81e6-6e88d6c1454e`. Deployed bundle location identifies `prepareLocalCheckpoint`'s semantic-role stop. No timeout expired and no checkpoint was replayed.
- Fixture cleanup verified true, zero failures; independent inspection afterward found zero Projects. First-failure log retained at `/tmp/task220-cloud-lifecycle.log`, exact telemetry at `/tmp/task220-error-query.log`. The fresh unchanged reproduction is recorded below; no runtime/test timeout or assertion was changed.
- Unchanged fresh reproduction `cloud-0330d68f` failed at the same checkpoint phase after 3,589 ms, error `4959fd71-a2d2-494a-83bd-45ca1531585e`; cleanup verified true with zero failures. Log `/tmp/task220-cloud-lifecycle-reproduce.log` retained. Added failure-only, byte-bounded role identity comparisons to the existing lifecycle test; these emit no argv/environment/source and change no acceptance assertion/deadline. The diagnostic result is recorded below. The user explicitly requested fixing the discovered test problems rather than deferring the failure.
- Diagnostic invocation `/tmp/task220-cloud-lifecycle-diagnostic.log` passed its first checkpoint (60,931 ms), then failed its second fresh journey at semantic restart, not a timeout (8,086 ms, `workspace.outcome_unknown`, error `6c808bb7-9265-4ada-9753-0cb897545200`). Both fixtures cleaned with zero failures.
- The user then explicitly directed: **"try to reproduce one more time if it dosnt happen again move on"**. The single additional invocation passed **both consecutive fresh journeys**, 603.18s, with unchanged assertions and deadlines. `cloud-06650d85`: SHA `07e6b2adf9b1371704b5032eb7834e9a754f7e34`, checkpoint `01a1083b-124c-7526-bdf7-3455981a1dd4`, snapshot `01a1083b-0e2d-7d42-8593-33f17eff224a`, checkpoint 69,029 ms. `cloud-0dbecf6e`: SHA `b4aa882b8428598ae58b99ebb0f3b852485a26fd`, checkpoint `01a1083e-9c59-7d9b-8622-00168b924842`, snapshot `01a1083e-98b8-70d2-8268-25090a0ad964`, checkpoint 29,949 ms. Both independently verified source+D1 and cleanup (`verified:true`, zero failures). Log `/tmp/task220-cloud-lifecycle-final-reproduce.log` retained. Further unchanged reproductions stopped per that direction; this is bounded acceptance, **not** an attribution or universal reliability claim. Native identity checks were not weakened.
- On the final forward-deployed version, Git recovery **passed**, 269.06s, `cloud-598bb7ba`, Project `prj_01m444cmgxe40bpdavnprqxg7e`, checkpoint SHA `13af108c7be8eb1d1d82acd88710af3bcb353ca5`. Actual compute destruction restored that SHA, clean `vibeeasy/dev`, no remotes, both commit objects via `git log`, historical change via `git diff`, absent pre-destroy sentinel, actual dev-server source and new source writes. Recorded artifacts and compute cleaned before ownership deletion.
- The accompanying three-cycle D1 recovery test failed **before checkpoint**, `cloud-cb04d887`, during migration preparation's `workspace.ensure`. Error `b34cb170-0f29-40f6-976a-26b0cb7974d4`, operation `e5cd6b52-02a5-4694-9614-ba13b35f9ee3`: provider phase `workspace_ensure.local_d1_migration`, duration 2,003 ms, 113,866 ms remaining, root `Native supervision failed (role_identity_unknown)`. This is not a timeout and was not a passing recovery suite. `/tmp/task220-cloud-recovery.log` and `/tmp/task220-recovery-error-query.log` retained. Independent post-cleanup inspection found zero Projects. Reused bounded identity diagnostics at this exact failing step; the subsequent focused D1 acceptance passed as recorded below. No deadline/assertion relaxed and no failed mutation replayed.
- Focused D1 run `cloud-b14066cb`, Project `prj_01m444q50nfp9tfvykh1psx033`, passed its first physical source+D1 replacement: SHA `a819dae24001f5bf8323b44f8849c58e208a2974`, checkpoint `01a1084e-d670-7957-a75e-a11643fb1b13`, snapshot `01a1084e-d0b9-7efc-ad7e-b5b2348eea1c`; boot changed `fc2b99d3-ec04-4d97-9da9-e4e2c565ac0e` → `1dc8582b-8962-4c5b-a1da-bc6c7006bd30`. Checkpointed source/SQLite values survived, dirty source/DB values did not, clean HEAD/current pair stayed exact, source editing/semantic/typecheck/build and actual preview passed. The same run subsequently passed cycles 2 and 3 and cleanup, completing the suite in 1,072.11s. Cycle 2: SHA `c4c2d845a3511a0a89d7174af072f28bb6298567`, checkpoint `01a10853-5bd9-7fbc-82ab-9e4ed213ee09`, snapshot `01a10853-53b3-7427-a7c7-971f372b2c0e`, new boot `77fd62e1-ec0e-4800-b969-f78aaa2e5bc3`. Cycle 3: SHA `963bb13ad1115a7d384b30dd13fab4275a651c31`, checkpoint `01a10857-e350-77f8-9198-1151bbe9be73`, snapshot `01a10857-dd8d-7d59-912c-756e9cdb6b19`, new boot `b3ab23ef-a8c4-49a2-a201-0071db39b808`. Each cycle retained the exact current pair and discarded ephemeral source/D1 changes. Compute cleanup and all three recorded D1 objects were removed; receipt-owned source cleanup completed. Log `/tmp/task220-cloud-d1-diagnostic.log` retained.

Provider/cloud/AX evidence:

- Final independent inspection after cleanup (`/tmp/task220-final-observe.log`) verified zero Projects, absent pre-reset Project, the exact single baseline, unchanged shared binding identities, ready Auth/Platform, no GitHub/dispatch bindings, and one 100% live version for each Worker. Final Platform version is `18e81a0e-6cfe-4d8a-b6db-c0d16a4e9f71`; Auth, preview and dashboard versions remain those recorded above.
- Actual development reset, publication, version/binding/readiness inspection and fresh hosted consumer tests passed. Source+D1 checkpoint passed in fresh journey `cloud-c11f10a9` (`a0f7d47bb627a70bc805150f0363a67ff933b257`, checkpoint `01a10831-0675-7e81-ac4c-80c516df6ada`, snapshot `01a10831-026f-7ec4-9ea2-ff1f38b2a008`) with independent PostgreSQL/R2 verification. That diagnostic invocation still failed its second journey at semantic restart (`6c808bb7-9265-4ada-9753-0cb897545200`), so it is not a passing suite. Final lifecycle reproduction, Git recovery and three-cycle source+D1 physical recovery subsequently passed. No new UI behavior or AX implementation was introduced.

Docs impact:

- Active docs now state the intentional development/full local reset, discarded old identities/Projects and internal-only hydration; removed stale live GitHub repository/configuration claims. Historical task evidence is preserved.

Deviations from task:

- Used the existing Drizzle migration implementation directly on the held verified DB connection while new connections were frozen, rather than opening a new `db:migrate` connection. This preserves the exact committed baseline and writer freeze.
- Exact legacy GitHub repository absence/deletion could not be established from HTTP 404; recorded ownership uncertainty per the task's explicit cleanup rule. No broad deletion.

Follow-ups intentionally not done:

- Production/dispatch rollout, Task 193 final acceptance, runtime-plumbing redesign, SDK upgrades, unrelated Docker cleanup and the local diagnose launcher issue are outside this outcome. Task 220 and parent 214 are closed; Task 193 is queued for its remaining acceptance-only scope. Earlier intermittent native identity failures remain unattributed and preserved, not erased by these successes.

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
