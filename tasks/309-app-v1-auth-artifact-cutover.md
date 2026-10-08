# Task 309 — Mutate Retained App v1 Artifact and Active Catalog

**Status:** Complete — authenticated retained App v1 and local/development catalog cutover passed on 2026-10-07.
**Priority:** P0
**Parent:** [278 — App Authentication Beta Plan](278-app-authentication-recipe.md)
**Depends on:** completed Tasks 303–306 and new Tasks 314–318. Tasks 307/308 are superseded/cancelled.
**Successor:** [310 — App Authentication Working/Live Acceptance](310-app-authentication-acceptance.md)

## Goal
Replace the unused retained App v1 artifact with the completed authenticated App source without introducing App v2 or compatibility layers.

## Hard precondition
Before changing retained artifact bytes, query real development/local PostgreSQL and prove:
```text
count(projects where template_version_id = APP_VERSION_ID) = 0
```

Also inspect any durable Project/template acceptance fixtures that could reference App v1.

If count is non-zero: STOP. Do not mutate retained artifact and do not invent migration/compatibility. Human decision required.

## Artifact mutation
Keep existing:
```text
template key = app
version = 1
APP_VERSION_ID unchanged
```

Replace:
```text
app-v1.json exact files
APP_SOURCE_REF digest
APP_INITIAL_SHA
```

Generate retained artifact from exact completed `templates/app` source using the repository's established deterministic tooling/procedure.

Do not hand-edit JSON independently from authoring source.

## PostgreSQL catalog
Do not edit migration 0012.
Add a new migration that updates the App v1 `source_ref` to the new exact digest and any Task-303 accounts metadata required by current schema.

Because hard precondition proves zero Project references, this is an intentional pre-use mutation of the catalog artifact.

## Documentation
Update active App standard/README/task queue truth:
```text
App v1 includes Better Auth Accounts
closed signup default
dashboard-managed first-user creation and password reset
user-owned Notes
Working/Live auth isolation
```

Remove active wording that App v1 lacks auth.

Historical completed Task 272/273–277 evidence may retain old statements as historical records; do not rewrite completion history unless current queue text incorrectly claims present behavior.

## Registry tests
Prove exact source_ref/digest/initial SHA and bootstrap materialization.
Changing mutable templates/app later must not mutate retained App v1 automatically.

## Acceptance criteria
- [x] zero-reference precondition proven against real DB;
- [x] APP_VERSION_ID remains unchanged;
- [x] App v1 retained bytes exactly match completed authenticated source;
- [x] source_ref and initial SHA updated deterministically;
- [x] additive catalog migration updates source_ref/capability truth;
- [x] no App v2/fallback/compatibility path;
- [x] active docs say App v1 includes Accounts;
- [x] registry/bootstrap/full gate pass.

## Stop condition
Stop after exact authenticated App v1 is active in the catalog. Task 310 owns real Working/Live acceptance.

## Non-goals
```text
No existing Project migration
No compatibility shim
No App v2
No Basic/Website/Game auth
```

## Completion report
```text
Zero-reference query/evidence:
APP_VERSION_ID:
New source_ref:
New initial SHA:
Artifact generation:
Catalog migration:
Docs:
Registry/bootstrap tests:
Full gate:
Deviations:
```
## Superseding account-flow clarification (2026-10-07)

The retained artifact contains the completed Task-314/315 generated-App internal account primitives, **no /setup or setup-code UI**, and source-owned closed public signup. Tasks 316–318 own Platform/BFF/dashboard and are not bundled in the generated App. Preserve zero-reference guard and deterministic artifact/catalog procedure unchanged.


## Implementation evidence (2026-10-07)

**Zero-reference query/evidence:** before modifying any retained bytes, read-only
transactions against persistent local PostgreSQL and development Neon through the
established Doppler `platform/test` cloud-test connection both returned **0** for:

```sql
SELECT count(*) FROM projects
WHERE template_version_id = '01995b6f-0000-7000-8000-000000000004';
```

This includes archived Projects. Both returned the prior App v1 descriptor.
Initial metadata inspection found both databases lacked the pending Accounts
column; separate successful queries above established the precondition without
that column. `dev_ops` contains infrastructure credentials, not `DATABASE_URL`;
no secret value was printed. Durable cloud acceptance fixtures were inspected:
`control-panel-preview.cloud.test.ts` imports the canonical registry values and
owns fresh disposable Projects/cleanup, rather than persisting a hard-coded App
source descriptor. PostgreSQL fixture tests likewise create isolated rows.

**Identity:** template key `app`, version `1` and `APP_VERSION_ID`
`01995b6f-0000-7000-8000-000000000004` are unchanged.

```text
New source_ref:
app/1/sha256:003be03e22d64ab062e137d2310be0f4e0a04abfe1a9ace4d1791ead16c1228f
New initial SHA:
b0304721d66c0cac4c245cc866ae4234a45a1681
```

**Artifact generation:** `/tmp/task309-generate.mjs` used sorted
`git -c core.fsmonitor=false ls-files -z templates/app` paths and exact UTF-8
file bytes to construct the 68-file manifest; SHA-256 is over compact
`JSON.stringify(files)`. The JSON artifact is that manifest formatted with two
spaces and a final newline. An independent temporary Git checkout used the exact
`template-bootstrap.ts` procedure: SHA-1 repository, empty Git template,
`vibeeasy/dev`, `core.autocrlf=false`, VibeEasy author/committer
`platform@vibeeasy.dev`, fixed `2000-01-01T00:00:00Z` dates, unsigned commit with
message `Template <source_ref>`. It verified clean status and no remote, then
removed its owned temporary checkout. Exact comparison confirmed all 68 retained
files match authoring source, including standalone lockfile, Accounts protocol,
create/reset services, user-owned Notes and closed signup. There is no setup UI.
Runtime registry imports only retained JSON, never mutable authoring paths.
Historical starter/acceptance artifacts are unchanged; no App v2 was introduced.

**Catalog migration:** additive `0017_app_accounts_artifact.sql`; migration 0012
and prior migrations remain unchanged. The ordinary migrator transaction blocks
Project writers with `SHARE ROW EXCLUSIVE`, rejects any active/archived App v1
reference and any unexpected prior descriptor, then updates only this version's
source_ref/Accounts metadata while temporarily disabling and restoring the
immutable-version trigger. Errors roll back the transaction; no network call or
provider operation participates. PostgreSQL 18's documented lock conflict rules
were checked in the [official locking documentation](https://www.postgresql.org/docs/18/explicit-locking.html)
and [ALTER TABLE documentation](https://www.postgresql.org/docs/18/sql-altertable.html).

Ordinary local and development migration succeeded without reset. Post-migration
read-only verification reports the exact new active descriptor, database/Accounts
both true, unchanged version ID, zero App v1 Project references and 18 applied
migrations in each database. Evidence: `/tmp/task309-local-migration.log`,
`/tmp/task309-development-migration.log`, `/tmp/task309-local-catalog.log`,
`/tmp/task309-development-catalog.log`.

**Docs:** active App standard, architecture, root README and generated App README
now describe Accounts, closed public signup, dashboard first-user create/reset,
user-owned Notes and separate Working/Live identities. Historical completion
records are preserved. Hosted Working/Live acceptance and matching Worker
publication remain Task 310; this task performs no deployment.

**Registry/bootstrap tests:** registry 5/5 passed. Real PostgreSQL focused 2/2
passed, including old Accounts backfill, active/archived reference veto,
unchanged catalog/trigger after rejection, successful pre-use cutover and applied
migration replay. Actual offline native bootstrap/rematerialization passed 1/1
(24 unrelated cases excluded by explicit filter), reproducing the exact new SHA
in two materializations; fixture cleanup verified three owned creations and zero
residue. Evidence: `/tmp/task309-integration.log`, `/tmp/task309-bootstrap.log`.
Initial registry test path/policy assertions and an accidentally inserted fixture
parameter were corrected before these passing runs; no product behavior,
timeout or meaningful assertion was weakened. Sandboxed Docker/socket access
failed preflight; the same real suite ran successfully with approved local access.

**Full gate:** `corepack pnpm check` passed all 27 deterministic tasks and
1,811 tests, with zero cached tasks, including real PostgreSQL, workerd, App D1,
client, build/typecheck, architecture, lint, docs/config and Sandbox parity checks.
Evidence: `/tmp/task309-check.log`. Final docs-only closeout also passed
`corepack pnpm docs:check` and `git diff --check`.

**Deviations:** none. Task 310 owns real Working/Live acceptance; no current
Project source was migrated and no production environment was touched.
