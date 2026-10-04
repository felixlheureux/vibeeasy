# Task 221 — Remove GitHub Backend, Configuration and Dependencies

**Priority:** P0  
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Depends on:** [219](219-r2-source-hydration-migration.md)  
**Successor:** [226](226-canonical-postgres-schema-migration-baseline.md)

## Task-size gate — must pass before implementation

One coordinated outcome:

~~~text
Project creation, checkpointing and hydration contain no GitHub runtime/provider dependency,
and the Platform no longer carries GitHub Project-source configuration or packages
~~~

This task removes the GitHub implementation. It does not preserve legacy Projects and it does not own the final PostgreSQL schema/migration squash. Task 226 immediately follows and deletes obsolete database schema/history across the whole pre-release database.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Search the current branch again after Tasks 217–219.

At minimum inspect:

~~~text
apps/platform/src/github/**
apps/platform/src/projects/service.ts
apps/platform/src/ide/**
apps/platform/src/sandbox/git.ts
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
packages/db/src/schema/repositories.ts
packages/db/src/schema/templates.ts
packages/db/src/schema/development-checkpoints.ts
active docs
~~~

The database schema files are inspected here only to remove code consumers of legacy provider identity. Task 226 owns deleting obsolete tables/columns and replacing migration history with one clean baseline.

## B. Replacement owners

Before deletion prove the current code owns these paths:

~~~text
Project creation
→ PostgreSQL Project + immutable template version
→ no repository provisioning

checkpoint
→ DirectoryBackup source backup + R2 D1 snapshot + PostgreSQL pointer

cold hydration
→ current DirectoryBackup source backup or exact immutable template

local agent Git
→ local repository only
→ no required remote

recovery
→ R2/PostgreSQL only
~~~

## C. State / race / retry model

There is no source migration/fallback state.

~~~text
new request after this task
→ no GitHub client path exists for Project source

old development database rows
→ disposable
→ Task 226/220 remove them rather than interpret them
~~~

Do not add a compatibility adapter because a dead DB column/table still exists temporarily between Tasks 221 and 226.

## D. Trust boundary

Never print GitHub private keys/tokens while removing configuration.

The platform repository's own Git checkout/release SHA is separate from customer Project source and must remain.

## E. Configuration ownership

Remove Project-source GitHub coordinates from canonical config and generated environment ownership:

~~~text
GITHUB_APP_PRIVATE_KEY_PKCS8
GITHUB_APP_ID
GITHUB_APP_INSTALLATION_ID
GITHUB_ORGANIZATION
VIBEEASY_CLOUD_TEST_GITHUB_*
GITHUB_TOKEN starter-sync requirement, if no other active owner exists
~~~

Re-read exact names before editing.

## F. Dependency ownership

Remove Octokit packages only after repository search proves no remaining valid consumer.

At authoring, root/package dependencies include GitHub/Octokit support. Do not keep unused packages "for later."

---

## Goal

Remove GitHub as a backend/provider/config/dependency for Project source while keeping local Git inside the Sandbox.

## Why now / dependency

Tasks 217–219 replace checkpoint publication, Project bootstrap and hydration. Once those are internal, the GitHub provider implementation is dead weight and must be deleted before the database is reduced to its clean final baseline.

## Locked decisions / invariants

~~~text
- no GitHub Project-source fallback
- no importer/exporter/sync
- no fake origin remote
- no RepositoryProvisioner compatibility adapter
- local Git remains installed and supported
- platform repository Git/VIBEEASY_RELEASE remains
- database compatibility is not required
- obsolete DB schema may temporarily remain only until immediate successor Task 226
- no production deployment in this task
~~~

## Scope

### Expected to change

~~~text
apps/platform/src/github/**
apps/platform/src/projects/**
apps/platform/src/ide/**
apps/platform/src/sandbox Git/provider seams
packages/config/**
apps/platform/scripts/wrangler-config.ts
apps/platform/wrangler.jsonc
doppler-template.yaml
tests/cloud GitHub fixtures/config
scripts/sync-starter.ts if obsolete
package.json / apps/platform/package.json / lockfile
active architecture/local-development/testing docs
~~~

### May change if required

~~~text
architecture checks preventing Project-source GitHub reintroduction
generated Worker configuration/types
tests proving config boots without GitHub keys
~~~

### Do not change

~~~text
final PostgreSQL table/column cleanup
packages/db/migrations/**
Neon development database contents
production
completed Tasks 215–216
Task 193 acceptance
~~~

Task 226 owns DB schema and migration history. Task 220 owns the actual Neon development reset/deployment.

---

# Engineering proof obligations

Prove mechanically:

~~~text
no active Platform Project-source GitHub/Octokit import
no Project-source GitHub config key required
config generation succeeds with GitHub credentials absent
projects.create reaches no GitHub provider
workspace.checkpoint reaches no GitHub provider
cold hydration reaches no GitHub provider
local git status/log/diff works with no required remote
repository/provider DB identity is no longer read by normal application paths
~~~

A stale unused database table is not a failure of this task if Task 226 owns it and no runtime code reads it.

---

# Implementation playbook

## Milestone 1 — remove runtime/provider path

Delete:

~~~text
GitHub Project-source client/provider
RepositoryProvisioner
remote clone/fetch/push publication/hydration behavior
repository lookup from active services
GitHub-specific recovery behavior/tests
~~~

Keep only local Git mechanics.

### Validate before continuing

Focused service/runtime tests with a GitHub seam that would throw if invoked.

## Milestone 2 — remove config/dependencies/tooling

Remove obsolete keys, generated projections, cloud fixtures, starter sync workflow and Octokit dependencies with no remaining owner.

Regenerate config/types and lockfile through repository-standard commands.

### Validate before continuing

~~~text
config doctor/scan
affected typechecks/tests
repository search for forbidden Project-source GitHub coordinates/imports
~~~

## Milestone 3 — local integrated proof

Run the replacement flows locally/in deterministic tests with GitHub credentials completely absent.

Do not deploy development yet; Task 220 will reset Neon and deploy the final code+schema baseline after Task 226.

---

# Failure / recovery cases

~~~text
remaining code import requires deleted provider
→ remove/migrate the consumer; do not restore compatibility

config generation still requires GitHub key
→ remove the stale owner

test fixture assumes repository ID/origin
→ rewrite it to internal source truth

DB type consumer still requires legacy repository schema
→ remove the runtime consumer now; Task 226 deletes schema next
~~~

# Tests / verification

~~~bash
corepack pnpm check:architecture
corepack pnpm config:scan
corepack pnpm check
~~~

Run focused tests first.

No cloud deployment is required here.

# Documentation impact

Update current docs so they no longer claim:

~~~text
GitHub is durable Project source
cold source clones/fetches GitHub
Project creation provisions a GitHub repository
GitHub credentials are a Platform runtime prerequisite
~~~

Historical task records stay historical.

# Acceptance criteria

- [ ] Project creation/checkpoint/hydration contain zero GitHub provider calls;
- [ ] normal application paths do not read provider repository identity;
- [ ] Project-source GitHub config keys are removed;
- [ ] obsolete GitHub cloud fixtures/tooling are removed or replaced;
- [ ] Octokit dependencies with no active owner are removed;
- [ ] local Git remains functional and remote-free;
- [ ] focused/full deterministic checks pass with GitHub credentials absent;
- [ ] Task 226 can delete repository/legacy DB schema without another runtime compatibility change.

# Stop condition

Stop when GitHub is absent from active Project-source code/config/dependencies and the repository is green.

Do not perform the DB migration squash or Neon reset here.

# Non-goals

~~~text
no legacy Project preservation
no DB upgrade path
no production rollout
no GitHub sync/export
no provider replacement
~~~

# Completion report

Use the task template report and include:

~~~text
deleted provider/config/package surfaces
remaining local-Git surfaces
repository search proving no active Project-source GitHub path
DB legacy schema intentionally handed to Task 226
tests
~~~
