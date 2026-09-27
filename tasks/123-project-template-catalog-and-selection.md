# Task 123 — Project Template Catalog and Selection

**Priority:** P0

## Goal

Introduce an extensible Project template catalog/version model and allow `projects.create` to select a template explicitly, defaulting to `starter`, without exposing provider repository or snapshot internals.

## Why now / dependency

Runs after Task 122 and before template snapshot publication. New-project cold bootstrap needs a durable answer to: "which exact template version owns this Project?"

## Required context

Read:

```text
- tasks/121-workspace-cold-start-acceleration.md
- tasks/122-sandbox-backup-storage-foundation.md completion report
- apps/platform/src/projects/**
- apps/platform/src/github/client.ts
- packages/db/src/schema/projects.ts
- packages/contracts/src/projects.ts after Task 117
- docs/project-vocabulary.md
- docs/agent-interface.md
```

## Current implementation / starting map

Current behavior:

```text
projects.create(name)
→ GitHubClient.ensureRepository(projectId, name)
→ one configured GITHUB_STARTER_TEMPLATE
→ generated Project repository
```

There is no template selector or immutable template version recorded on the Project.

## Locked decisions / invariants

```text
- `starter` is the default template key.
- template is a VibeEasy concept; GitHub template repository is internal implementation metadata.
- the public create selector is a stable template key, not repository/snapshot/image ID.
- Projects record one exact immutable template version selected at creation.
- adding future templates must not require a projects-table redesign.
- existing Projects created before this feature must receive a deterministic migration/default consistent with pre-beta reset/migration policy.
- template publication/activation is not implemented in this task.
- repository provisioning remains convergent and preserves Task-62 lost-response semantics.
```

## Scope

Includes:

```text
- DB schema for template definitions/versions or equivalently narrow durable model;
- Project relation/fields identifying exact template version;
- public contracts for optional template selector on project creation;
- server-side default resolution to starter;
- ProjectsService + GitHub repository provisioner plumbing to use selected template's source repository;
- focused API/service persistence tests.
```

### Expected to change

```text
- packages/db/src/schema/**
- packages/contracts/src/projects.ts
- apps/platform/src/projects/**
- apps/platform/src/github/client.ts or narrow repository provisioner interface
- tests/docs directly owning project-create contract
```

### Do not change

```text
- Sandbox backup creation/restoration
- template snapshot publication
- WorkspaceManager cold boot
- control panel template picker unless already required by active public surface
```

## State / race / retry model

```text
Authoritative state:
PostgreSQL template/version rows + Project's selected version.

Creation atomicity:
Project durable intent and selected template version must converge to one identity under duplicate project creation.

Provider retry:
GitHub repository generation remains deterministic by Project ID and uses the selected template source; lost provider response is reconciled by existing repository identity.
```

## Engineering proof obligations

```text
- omitted template resolves to starter;
- explicit valid template resolves to its active immutable version;
- unknown/inactive template fails before provider side effects;
- duplicate/lost-response create cannot switch template versions after Project intent exists;
- public results do not expose GitHub/snapshot/provider IDs.
```

## Implementation playbook

### Milestone 1 — Durable template/version model

Add the smallest schema and seed/default path for `starter`.

### Milestone 2 — Public create selection + service invariants

Add optional template key and resolve it before repository provisioning.

### Milestone 3 — Provider template source

Make repository generation consume the resolved template source through the existing narrow provisioner path.

## Verification ladder

```bash
corepack pnpm --filter @vibeeasy/db test
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check:architecture
corepack pnpm check
```

## Acceptance criteria

- [x] starter is a durable/default template;
- [x] projects.create accepts optional template key;
- [x] every Project records an exact immutable template version;
- [x] unknown/inactive templates fail without provider side effects;
- [x] create convergence cannot silently change selected template version;
- [x] GitHub generation uses internal source metadata for that version;
- [x] focused + full validation is green.

## Non-goals

```text
- No user-created templates.
- No template marketplace.
- No template snapshot publishing.
- No per-template container image.
```

## Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
