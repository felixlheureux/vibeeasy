# Task 123 — Project Template Catalog and Selection

**Priority:** P0

## Goal

Introduce an extensible Project template catalog/version model and allow `projects.create` to select a template explicitly, defaulting to `starter`, without exposing provider repository internals.

## Current status / architecture note

**Completed product foundation.**

Task 123 is intentionally retained after the Task-121 workspace-snapshot experiment was removed from the beta architecture.

Template selection is independent of filesystem backup/restore:

```text
projects.create({ template?: "starter" })
→ resolve exact immutable ProjectTemplateVersion
→ use that version's GitHub template source repository
→ generate the Project's own GitHub repository
→ record selected template version on Project
```

The Project's generated GitHub repository is the durable source used by the beta workspace runtime. No prepared template snapshot is required.

## Required context

Read:

```text
- apps/platform/src/projects/**
- apps/platform/src/github/client.ts
- packages/db/src/schema/projects.ts
- packages/db/src/schema/templates.ts
- packages/contracts/src/projects.ts
- docs/project-vocabulary.md
- docs/agent-interface.md
```

## Starting behavior before Task 123

Before this task:

```text
projects.create(name)
→ GitHubClient.ensureRepository(projectId, name)
→ one configured starter template repository
→ generated Project repository
```

There was no public template selector or immutable template version recorded on the Project.

## Locked decisions / invariants

```text
- `starter` is the default template key.
- template is a VibeEasy concept; GitHub template repository is internal implementation metadata.
- the public create selector is a stable template key, not repository/image/provider ID.
- Projects record one exact immutable template version selected at creation.
- adding future templates must not require a projects-table redesign.
- existing Projects receive deterministic starter/default migration behavior.
- repository provisioning remains convergent and preserves Task-62 lost-response semantics.
- filesystem snapshot publication/restore is NOT part of template selection.
```

## Implemented scope

```text
- durable template definitions/versions;
- Project relation identifying exact template version;
- optional template selector on project creation;
- server-side default resolution to starter;
- ProjectsService + GitHub repository provisioner plumbing using selected template source repository;
- focused API/service persistence tests.
```

### Authoritative paths

```text
packages/db/src/schema/templates.ts
packages/db/src/schema/projects.ts
packages/contracts/src/projects.ts
apps/platform/src/projects/**
apps/platform/src/github/client.ts
```

## State / race / retry model

```text
Authoritative template state:
PostgreSQL template/version rows + Project's immutable selected version.

Durable source after creation:
Project's generated GitHub repository.

Creation atomicity:
Project durable intent and selected template version converge to one identity under duplicate creation.

Provider retry:
GitHub repository generation remains deterministic by Project ID and uses selected template source; lost provider response is reconciled through existing repository identity.
```

## Engineering proof obligations

```text
- omitted template resolves to starter;
- explicit valid template resolves to its active immutable version;
- unknown/inactive template fails before provider side effects;
- duplicate/lost-response create cannot switch template versions after Project intent exists;
- public results do not expose GitHub/provider IDs;
- template selection does not require a workspace backup/publication row.
```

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
- [x] public template behavior does not expose or depend on filesystem snapshot internals;
- [x] focused + full deterministic validation was green at completion.

## Non-goals

```text
- No user-created templates.
- No template marketplace.
- No template filesystem snapshot publishing.
- No per-template container image.
- No workspace cold-start optimization.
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
