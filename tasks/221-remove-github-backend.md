# Task 221 — Remove GitHub Backend, Configuration, Schema and Dependencies

**Priority:** P0 — final child of Task 214  
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Depends on:** [220](220-development-r2-source-cutover.md)

## Task-size gate — must pass before implementation

One coordinated removal outcome:

~~~text
the VibeEasy backend has zero GitHub dependency for Project source,
creation, checkpoint, hydration, config, schema or cloud acceptance
and development proves operation with GitHub credentials absent
~~~

All replacement paths must already be green. Do not add future GitHub sync/export here.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Search the current branch for all GitHub/source-repository references before deleting.

At minimum inspect:

~~~text
apps/platform/src/github/**
apps/platform/src/projects/service.ts
apps/platform/src/ide/**
apps/platform/src/sandbox/git.ts
packages/db/src/schema/repositories.ts
packages/db/src/schema/templates.ts
packages/db/src/schema/development-checkpoints.ts
packages/config/src/contract.ts
packages/config/src/environments.ts
apps/platform/scripts/wrangler-config.ts
apps/platform/wrangler.jsonc
doppler-template.yaml
tests/cloud/config.ts
tests/cloud/providers/github.ts
tests/cloud/workspace-git-recovery.cloud.test.ts
scripts/sync-starter.ts
apps/platform/package.json
package.json
active docs
~~~

Do not rely only on this list; run repository search after Tasks 215–220.

## B. Known-good replacement owners

Before deletion prove:

~~~text
Project creation
→ PostgreSQL + immutable template version

checkpoint
→ DirectoryBackup source backup + R2 DB snapshot + PostgreSQL pointer

cold hydration
→ current DirectoryBackup source backup or exact template

local agent Git
→ local repo only

cloud recovery
→ R2/PostgreSQL
~~~

## C. State/race/retry model

No dual source remains after this task.

Task 220 may already delete exact VibeEasy-owned legacy development repositories as part of the authorized Project-domain reset. If any exact-owned legacy repositories remain, this task may delete them as final cleanup.

Deletion response loss must be reconciled by exact provider identity/absence.

Never broaden cleanup to unrelated repositories. Backend credentials/code must be removed regardless of whether an uncertain/unowned remote repository is left untouched.

## D. Trust boundary

Never print GitHub private keys/tokens during removal or scans.

Config assertions operate on key names/typed projections.

## E. External guarantees

No GitHub behavior remains in runtime correctness.

Any optional legacy remote deletion uses official provider semantics only.

## F. Configuration ownership

Remove obsolete Project-source coordinates:

~~~text
GITHUB_APP_PRIVATE_KEY_PKCS8
GITHUB_APP_ID
GITHUB_APP_INSTALLATION_ID
GITHUB_ORGANIZATION
VIBEEASY_CLOUD_TEST_GITHUB_*
GITHUB_TOKEN starter sync requirement
~~~

Preserve the platform repository's own Git-derived release SHA behavior; that is not customer Project GitHub storage.

## G. Applicable rules

~~~text
typed config contract
→ remove keys + projections + tests

DB schema
→ canonical Drizzle migration

dependencies
→ remove Octokit packages if no remaining valid consumer

architecture
→ cheap precise check preventing Project-source GitHub provider reintroduction when appropriate
~~~

---

## Goal

Delete the legacy GitHub Project-source implementation and all associated configuration, database metadata, packages, scripts, tests and active documentation, then prove development creation/checkpoint/recovery with GitHub credentials absent.

## Why now / dependency

Task 220 clean-resets pre-cutover development Project state and proves the replacement architecture with fresh Projects. No retained-Project compatibility precondition remains. Keeping old provider code afterward would create ambiguous fallback behavior.

## Final schema decisions — locked

After migration:

~~~text
development_checkpoints
→ source_backup_id required for active/new rows
→ legacy source_sha association removed if not needed
→ Git commit metadata lives on development_source_backups

repositories table
→ remove if it has no active non-GitHub owner

project_template_versions.source_repository
→ remove
~~~

Do not retain generic repository schema "for later" without an active owner.

## Scope

Remove or modify:

~~~text
GitHub provider client/tests
RepositoryProvisioner
repository lookup in IDE
remote clone/fetch/push checkpoint/hydration code
GitHub cloud fixtures/config
GitHub-specific recovery test
starter:sync GitHub workflow
GitHub App config/secrets
Octokit dependencies
repositories schema/table
template source_repository
legacy checkpoint source_sha if fully superseded
generated Worker config/types
active docs
~~~

Preserve:

~~~text
local Git executable inside Sandbox
git add/commit/status/diff/log/blame/restore/bundle
platform source repository Git/VIBEEASY_RELEASE
.gitignore
historical completed task records
~~~

Do not add:

~~~text
GitHub import/export
another Git provider
R2 Git smart server
fake origin remote
compatibility aliases
unused provider interfaces
~~~

---

# Engineering proof obligations

Prove mechanically:

~~~text
no active Platform Octokit/GitHub provider import
no Project-source GitHub config key
Platform config generation succeeds without GitHub credentials
projects.create succeeds with GitHub absent
workspace.checkpoint succeeds with GitHub absent
cold ensure after physical destruction restores DirectoryBackup source + R2 D1
new no-checkpoint Project boots exact template
local git status/log/diff works
no origin remote required
fresh post-reset Project remains authorized/recoverable
DB migration finds no unmigrated legacy source before dropping fields
~~~

---

# Implementation playbook

## Milestone 1 — provider/runtime/schema cleanup

Delete legacy provider/client and remote runtime paths.

Migrate final DB/template/checkpoint schema.

Regenerate canonical DB artifacts/types.

After Task 220's authorized development Project-domain reset, no legacy Project/source rows should require preservation. Fail on unexpected residual rows/ownership ambiguity rather than inventing compatibility handling.

## Milestone 2 — config/dependency/tooling cleanup

Remove GitHub keys from:

~~~text
CONFIG_CONTRACT
EnvironmentConfig
Wrangler generation/config
Doppler template
cloud-test config
package dependencies
starter sync scripts
local-development docs
~~~

Remove Octokit packages with no remaining consumer.

Update/replace GitHub cloud recovery fixture with R2 source recovery evidence.

## Milestone 3 — final development proof with credentials absent

Deploy a development artifact whose final config does not contain the removed GitHub coordinates.

Run:

~~~text
new Project create/bootstrap
edit/checkpoint
physical destroy
cold exact source+D1 restore
semantic/build/preview
fresh post-reset Project read/recovery smoke
~~~

Use R2/PostgreSQL evidence only.

---

# Failure / recovery cases

~~~text
schema migration sees unmigrated legacy row
→ stop

config generator still requires removed key
→ fail and fix owner

Octokit import remains
→ cleanup incomplete

partial development deployment
→ preserve evidence; no blind retry

cold restore attempts GitHub
→ hard acceptance failure
~~~

# Tests

Focused:

~~~text
Projects integration
checkpoint integration
native DirectoryBackup restore
config contract/projections
cloud config
architecture checks
~~~

Then:

~~~bash
corepack pnpm check
corepack pnpm test:native
~~~

Real development R2 recovery proof is mandatory.

# Documentation impact

Active architecture must state:

~~~text
VibeEasy owns durable Project source in R2
PostgreSQL owns current checkpoint
Git is local workspace tooling
GitHub is not currently integrated
~~~

Remove GitHub App/starter-sync setup instructions.

Historical task files stay historical.

# Acceptance criteria

- [ ] no GitHub provider/client code remains in active Platform source path;
- [ ] no Project-source GitHub config/secrets/test credentials remain;
- [ ] obsolete repositories/source_repository/legacy checkpoint source fields are removed or an active non-GitHub owner is explicitly proven;
- [ ] no unused Octokit dependency remains;
- [ ] GitHub starter sync workflow is removed;
- [ ] local Git tooling remains functional;
- [ ] development deploy works with GitHub credentials absent;
- [ ] new Project create/checkpoint/cold restore works without GitHub;
- [ ] fresh post-reset development Project remains recoverable with GitHub credentials absent;
- [ ] full deterministic/native/cloud R2 recovery evidence is green;
- [ ] parent Task 214 can close and Task 193 resumes against R2-only durability.

# Stop condition

Stop when backend Project source is truly GitHub-free.

# Non-goals

~~~text
no GitHub sync
no import/export
no GitLab/Bitbucket
no self-hosted Git service
no production rollout
~~~

# Completion report

Use the template report and additionally list:

~~~text
Removed code:
Removed config keys:
Removed schema:
Removed dependencies:
Remaining Git/GitHub references and why:
Development deployment without GitHub credentials:
DirectoryBackup source + R2 D1 recovery evidence:
Fresh post-reset Project evidence:
~~~
