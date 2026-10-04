# Task 221 — Remove GitHub Backend, Configuration and Dependencies

**Status:** Complete — 2026-10-04; no deployment or database reset.

**Priority:** P0  
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Depends on:** [219](219-r2-source-hydration-migration.md)  
**Successor:** [227](227-remove-github-starter-publication.md), then [226](226-canonical-postgres-schema-migration-baseline.md)

## Task-size gate — must pass before implementation

One coordinated outcome:

~~~text
Project creation, checkpointing and hydration contain no GitHub runtime/provider dependency,
and the Platform no longer carries GitHub Project-source configuration or packages
~~~

This task removes the GitHub implementation. It does not preserve legacy Projects and it does not own the final PostgreSQL schema/migration squash. Task 226 follows the starter-publication cleanup in Task 227 and deletes obsolete database schema/history across the whole pre-release database.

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
- obsolete DB schema may temporarily remain only until schema cleanup Task 226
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

- [x] Project creation/checkpoint/hydration contain zero GitHub provider calls;
- [x] normal application paths do not read provider repository identity;
- [x] Project-source GitHub config keys are removed;
- [x] obsolete GitHub cloud fixtures/tooling are removed or replaced;
- [x] Octokit dependencies with no active owner are removed;
- [x] local Git remains functional and remote-free;
- [x] focused/full deterministic checks pass with GitHub credentials absent;
- [x] Task 226 can delete repository/legacy DB schema without another runtime compatibility change.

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


## Completion evidence — 2026-10-04

Implemented:
- Deleted the Platform GitHub client/tests, GitEgress credential handler/tests, immutable repository policy RPC/interception, remote publication methods and exact-remote-SHA confirmation seam. Removed unused GitHub telemetry events.
- Removed GitHub keys/coordinates from the canonical contract, environment config, Platform secret projection, Wrangler generation/base config, deployment tooling and Doppler template. Regenerated Worker types and the lockfile; deleted root/Platform Octokit dependencies and obsolete starter-sync tooling.
- Removed cloud GitHub credentials, fixture setup, repository cleanup and remote-branch diagnostics. Existing cloud recovery suites now observe PostgreSQL source-backup records, independently inspect the exact R2 object, and verify restored source/HEAD with local Git. Owned fixture cleanup deletes recorded source objects through the actual source bucket binding and verifies absence before deleting durable ownership; it never scans the bucket.
- Removed the queued deployment service's repository lookup. Its existing verification/build ports receive the exact Project revision. This is consumer cleanup, not a new production adapter or production acceptance claim.
- Added architecture enforcement against Project-source GitHub imports/backend, Octokit packages and obsolete repository/publication access. Removed dead provider mocks from PostgreSQL admission/lifecycle/MCP tests and the AX fixture.

Engineering evidence:
- Authoritative path reused: ProjectsService PostgreSQL admission + immutable template registry; HeadlessIdeService source/D1 checkpoint protocol; WorkspaceManager internal backup/template hydration; ProjectSandbox DirectoryBackup + operation receipts.
- State/atomicity/concurrency: PostgreSQL remains durable business truth; the existing Project lease, source consistency checks, immutable R2 artifacts, receipt reconciliation and atomic current-pair pointer remain authoritative. Generic unknown command/backup effects still remain fenced after receiver settlement; the removed remote-publication special case has no product owner.
- Config ownership: EnvironmentConfig/CONFIG_CONTRACT and narrow projections remain the only config path. Platform secret projection works with only SANDBOX_ACCESS_SECRET; types/local/deploy generation runs with an allowlisted child environment containing no GitHub keys. Platform checkout Git and VIBEEASY_RELEASE are retained.
- Trust/bounds: no secrets were printed; token redaction stays for arbitrary untrusted output. Cloud source inspection uses bounded metadata rather than collecting archives; cleanup uses at most 1,000 recorded keys from PostgreSQL ownership. Snapshot and source bucket bindings are resolved independently.
- Local Git retained: deterministic initialization on vibeeasy/dev, commit/revision verification, history/status/diff and .git retention in backups, with no required remote.
- Shortcuts avoided: no compatibility adapter, importer, fake origin, alternative source authority, custom archive/transfer, schema compatibility layer, timeout increase or deployment.

Research:
- Inspected pinned @cloudflare/sandbox 1.0.0 package exports/types (DirectoryBackup container exec/interceptOutboundHttp capability and intercept lifecycle) and Wrangler 4.136.2 generation.
- Checked current official [DirectoryBackup reference](https://developers.cloudflare.com/sandbox/reference/directory-backups/) and [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/). The private per-operation gateway remains exported and its interceptor is retained on runtime configuration; deleting Git credential mediation does not remove source transfer. No external API or package version was upgraded.

Tests:
- Focused Sandbox unit suites: 55/55 passed.
- Focused PostgreSQL admission/lifecycle/checkpoint/hydration/deployment suites: 76/76 passed.
- Coordinator workerd suite: 6/6 passed.
- Cloud config/cleanup/preflight/operator helper suites: 40/40 passed before the added source-helper cases; final source operator + config generation selection: 23/23 passed (22 operator cases and one three-mode generation test). These are deterministic helper tests, not hosted acceptance.
- Config package tests passed; added minimal-secret projection coverage was included in the full gate. Architecture regressions: 23/23 passed. Config doctor --offline, scan, docs and affected typechecks passed.
- Full corepack pnpm check --summarize passed: 25/25 tasks executed, zero cache hits, 76.669 seconds. Summary: .turbo/runs/3KEtI5a4iiFkIocKWY2S8tPK8dy.json. Includes all deterministic package/PostgreSQL/workerd/CLI tests, typechecks, dashboard build, live local D1 and static checks. Nonfatal existing lint warnings remain.
- Focused native selection passed 4/4 (16 cases intentionally excluded by selector): real backup/physical restore with remote-free status/log/diff, offline exact-template bootstrap, HTTP preview transport and Vite HMR. Pinned fixture image sha256:3af1bd4755793657b74fc0ddd756838def0cb475b30bc437aaaa23934df10c7a; cleanup verified ten owned creations and zero residue. Full native aggregate was not run for this deletion task.
- AX runner: 13/13 passed, zero unsafe retries. Final cloud/tooling typechecks and check:static passed after fixture/docs cleanup.

Failure/recovery evidence:
- PostgreSQL suites retain quota races, intent replay/rollback, lease-time source selection, fail-closed hydration, source/D1 pointer isolation and lost-response recognition. Queued deployment test proves exact revision handoff, unavailable source rejection, authorization/idempotency, failed-candidate preservation and unknown activation state without repository metadata.
- Unit/workerd suites retain stale admission and unknown durable-effect fencing; completed nonzero commands settle without a remote publication receipt. Native proof verifies actual physical replacement and offline template staging recovery; deliberate restore-over-existing-target rejection emits an expected provider error during the passing test.
- Initial cloud-helper failures came from obsolete remote-SHA diagnostic expectations and missing source-bucket test bindings; corrected to the removed-provider contract and the separate internal source boundary. No test deadline/retry was changed. pnpm registry verification initially hit sandbox DNS restrictions; approved frozen installation completed with pinned versions.

Provider/cloud/AX evidence:
- Local native SDK/shim/Docker/workerd proof executed; deterministic AX executed.
- Hosted cloud suites, public egress and production acceptance were not executed. Task 220 owns the clean development reset/deployment and R2-only hosted proof; Task 193 remains the later final acceptance. No provider resources, Doppler secrets or Neon data were changed by this task.

Docs impact:
- Updated AGENTS.md, README and active architecture, configuration, code-architecture, testing, local-development, Doppler bootstrap, infrastructure, resource naming and starter/source docs to describe internal durability and remove obsolete prerequisites. Historical completion records remain unchanged.

Deviations from task:
- Current-branch search found the queued deployment service still reading repositories. Removed that runtime consumer and changed only its existing narrow source/build contract so Task 226 can delete legacy schema without another runtime compatibility change. Production adapter implementation/rollout remains outside this task.

Follow-ups intentionally not done:
- Task 227 was queued during implementation and is next. It owns any remaining starter publication cleanup and independent verification of the manually deleted remote; starter-sync removals already completed here remain in place.
- Task 226 owns obsolete PostgreSQL schema (repositories and legacy template/checkpoint fields) and the single migration baseline. Those files/history remain unchanged here.
- Task 220 owns the Neon development reset, deployment, provider artifact retirement and fresh R2-only cutover; Task 193 owns final recovery acceptance. This agent made no commit or deployment.
