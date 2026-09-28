# Task 137 — Snapshot Publication, Config, and Schema Cleanup

**Priority:** P0

## Task-size gate

One dominant outcome:

> Remove the Task-121 snapshot subsystem from beta application/config/schema surfaces after Task 136 has made the live runtime Git-only.

This task does **not** change ordinary workspace runtime behavior; Task 136 already owns that. It removes dead backup/publication plumbing and makes the repository architecture match the simplified beta model.

## Goal

After this task, closed-beta code/config/schema must not require workspace backup publication, R2 backup credentials, snapshot metadata tables, bootstrap-claim state, or snapshot-only cloud fixtures.

The only retained template persistence is Task 123:

```text
project_templates
project_template_versions
projects.template_version_id
```

## Why now / dependency

Run only after Task 136 is green. Removing schema/config first would make the still-active runtime fail in confusing ways.

## Required context

Read:

```text
- tasks/135-beta-workspace-persistence-simplification.md
- tasks/136-beta-git-workspace-runtime-simplification.md completion report
- docs/configuration.md
- docs/platform-infrastructure.md
- packages/config/src/contract.ts
- packages/config/src/environments.ts
- packages/db/src/schema/templates.ts
- packages/db/src/schema/projects.ts
- packages/db/src/schema/project-workspace-snapshots.ts
- apps/platform/src/sandbox/backups.ts
- apps/platform/src/sandbox/template-publication.ts
- apps/platform/src/templates/publication.ts
- apps/platform/src/http/api.ts
- scripts/publish-template.ts
- apps/platform/scripts/wrangler-config.ts
- infra/modules/cloudflare-platform/**
```

## Locked decisions

### Keep Task-123 product model

Keep:

```text
project_templates
project_template_versions
projects.template_version_id
GitHub template source metadata
projects.create optional template key
```

Remove snapshot-only extension:

```text
project_template_publications
project_workspace_snapshots
projects.workspace_bootstrap_claimed_at
```

### Forward migration only

Historical migration files `0001`–`0004` may already be applied in shared development/production databases.

Do **not** edit/delete those SQL files or rewrite migration journal history.

Generate/add one new forward migration that removes snapshot-only database state while preserving template catalog/version data.

Expected SQL effect:

```sql
DROP TABLE IF EXISTS project_workspace_snapshots;
DROP TABLE IF EXISTS project_template_publications;
ALTER TABLE projects DROP COLUMN IF EXISTS workspace_bootstrap_claimed_at;
```

Because `project_templates.active_version_id` was previously guarded by a publication-existence trigger/function, inspect the exact current database migration ownership before dropping publication tables. Remove or replace snapshot-publication-specific activation trigger/function so template activation continues to work without requiring a backup publication row.

The final template rule should simply be:

```text
active version must belong to that template
```

Do not require a filesystem snapshot to activate a Git template version.

Preserve template/version immutability triggers unless current schema proves they are tied incorrectly to publication.

## Config cleanup

Closed-beta Platform no longer requires workspace-backup secrets.

Remove from required config/deploy projection:

```text
TEMPLATE_PUBLISH_TOKEN
R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID
R2_WORKSPACE_BACKUPS_SECRET_ACCESS_KEY
BACKUP_BUCKET_NAME as Platform runtime variable
BACKUP_BUCKET as Platform Worker R2 binding
```

Update:

```text
packages/config/src/contract.ts
packages/config/src/load-node.ts
packages/config/tests/**
doppler-template.yaml
docs/doppler-bootstrap.md
apps/platform/src/env.ts
apps/platform/scripts/wrangler-config.ts
apps/platform/wrangler.jsonc or generated-config expectations
scripts/deploy-platform.ts only if projection shape requires it
```

The Cloudflare account ID remains if used by non-backup infrastructure/tests.

`VIBEEASY_QUOTA_MAX_SNAPSHOT_BYTES` may be used by later D1 snapshot work (Tasks 85–87), so **do not remove generic product snapshot quota fields merely because workspace backups are removed**. Distinguish workspace filesystem backup from development D1 snapshot limits.

## Infrastructure decision

The R2 workspace backup buckets may remain provisioned as inert infrastructure for post-beta Task 139.

Preferred cleanup for beta:

```text
KEEP physical bucket + lifecycle policy
REMOVE Platform Worker binding/runtime dependency
REMOVE Platform Worker required S3-style R2 credentials
```

This avoids destructive cloud cleanup and preserves a cheap future optimization path.

If the current OpenTofu module cannot keep the bucket without wiring it into Platform runtime, refactor the module output/consumer seam rather than deleting the bucket.

Do not destroy R2 objects/buckets in this task.

## Application/provider cleanup

Delete snapshot-only implementation when no caller remains:

```text
apps/platform/src/sandbox/backup-port.ts
apps/platform/src/sandbox/backups.ts
apps/platform/src/sandbox/backups.test.ts
apps/platform/src/sandbox/template-publication.ts
apps/platform/src/sandbox/template-publication.test.ts
apps/platform/src/templates/publication.ts
scripts/publish-template.ts
internal POST /internal/templates/:key/versions/:version/publish endpoint
publication-only GitHub repository identity helper if unused elsewhere
```

If a helper is shared by another live capability, retain only the shared part.

Remove package scripts such as:

```text
template:publish
```

if no beta path consumes them.

## Test cleanup

Remove snapshot-only tests/fixtures:

```text
apps/platform/tests/integration/project-snapshot.integration.test.ts
apps/platform/tests/integration/template-publication.integration.test.ts
snapshot-only migration expectations
snapshot-only cloud PostgreSQL fault helpers
old workspace-cold-start cloud acceptance file (Task 138 replaces it)
```

Do not remove general cloud test infrastructure used by other suites.

## Documentation/task cleanup

Update active docs so they describe beta truth:

```text
GitHub = durable development source
Sandbox filesystem = ephemeral
cold rebuild = Git + pnpm
workspace backup optimization = post-beta Task 139
```

Candidate docs:

```text
docs/architecture.md
docs/local-development.md
docs/testing.md
docs/platform-infrastructure.md
docs/doppler-bootstrap.md
docs/configuration.md if backup examples are active-contract language
```

Remove snapshot-publication commands from operator docs.

Do not erase historical Git commits or task completion reports to pretend the experiment never happened. The active execution queue is cleaned separately below.

## Old Task-121 task files

After Tasks 136/137 redefine the architecture, the old active task family becomes obsolete:

```text
121-workspace-cold-start-acceleration.md
122-sandbox-backup-storage-foundation.md
124-template-workspace-snapshot-publication.md
125-new-project-template-snapshot-bootstrap.md
126-existing-project-workspace-snapshot-resume.md
127-workspace-cold-start-cloud-acceptance.md
130-sandbox-runtime-image-alignment.md
```

Task 123 is retained.

Delete the obsolete task files rather than leaving conflicting executable instructions in the repository.

If additional 131–134 Task-121 repair files exist on current main by implementation time, delete those too.

Task 135 becomes the new parent record; Tasks 136–139 are the current truth.

## Implementation playbook

### Milestone 1 — Remove dead application/provider/config paths

1. Confirm Task 136 left no live snapshot runtime callers.
2. Delete publication/backup implementation and tests listed above.
3. Remove private publication endpoint/tooling.
4. Remove required backup secrets and Worker binding projection.
5. Keep physical R2 bucket infrastructure inert.
6. Update generated Worker types/config through canonical scripts rather than manual editing.

Useful scans:

```bash
git grep -nE 'TEMPLATE_PUBLISH_TOKEN|R2_WORKSPACE_BACKUPS|BACKUP_BUCKET_NAME|BACKUP_BUCKET|TemplatePublication|createPreparedTemplate|WorkspaceBackupStore' -- \
  apps packages scripts config docs doppler-template.yaml
```

Expected remaining matches after cleanup must be explainable as:

```text
post-beta Task 139 docs/task text
OpenTofu inert bucket resource naming only
```

### Milestone 2 — Forward DB cleanup migration

1. Update current Drizzle schema to remove publication/snapshot/claim state.
2. Keep template/version tables + Project FK.
3. Generate a forward migration using the repository's canonical Drizzle workflow.
4. Inspect generated SQL manually for trigger/function ordering before applying.
5. Update integration migration tests.
6. Prove existing Project/template rows survive migration.

Required DB tests:

```text
starter template/version survives
Project.templateVersionId survives
projects.create template resolution still works
publication/snapshot tables absent after migration
workspaceBootstrapClaimedAt absent from schema
active template version no longer depends on publication backup row
```

Use the project's normal generation command rather than hand-authoring Drizzle metadata.

### Milestone 3 — Active docs/tasks cleanup

1. Update durable docs to beta Git-only persistence.
2. Delete obsolete Task-121 task files except Task 123.
3. Update `tasks/README.md`:
   - remove Workspace cold-start acceleration gate;
   - insert Task 135 simplification gate before remaining unfinished phases;
   - sequence `136 → 137 → 138`;
   - closed-beta release gate uses Parent 135, not Parent 121;
   - add Task 139 to explicit post-beta list.
4. Ensure no active docs instruct operators to publish workspace template snapshots.

## Verification ladder

```bash
# DB
corepack pnpm --filter @vibeeasy/db test

# platform
corepack pnpm --filter @vibeeasy/platform test

# config
corepack pnpm config:scan
corepack pnpm config:doctor

# docs / architecture
corepack pnpm docs:check
corepack pnpm check:architecture

# complete deterministic gate
corepack pnpm check
```

If `config:doctor` requires external credentials in the current environment, run the deterministic subset supported by the repository and report the missing external prerequisite accurately; do not weaken config checks.

## Acceptance criteria

- [ ] no live beta code references workspace/template backup restore/create paths;
- [ ] Task-123 template selection remains fully functional;
- [ ] snapshot publication/project snapshot/claim schema is removed through a new forward migration;
- [ ] historical migration files are untouched;
- [ ] backup-specific Platform secrets/bindings are no longer required;
- [ ] physical R2 bucket may remain but is inert from Platform runtime;
- [ ] publication endpoint/tooling and snapshot-only tests are deleted;
- [ ] obsolete Task-121 task files are removed from the repository/queue;
- [ ] active docs describe Git+pnpm beta persistence;
- [ ] `corepack pnpm check` is green.

## Completion report

Report exactly:

```text
Deleted application/provider files:
Config/secrets removed:
Infrastructure intentionally retained:
Forward migration:
Task-123 behavior proof:
Old task files removed:
Docs updated:
Tests:
Full deterministic gate:
Deviations:
```
