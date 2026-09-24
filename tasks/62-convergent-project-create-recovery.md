# Task 62 — Convergent Project Create and Lost-Response Recovery

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: make ordinary project creation safe to retry after response loss without caller-generated opaque idempotency keys or duplicate GitHub repositories.

```text
- AppsService durable create intent + existing GitHub ensureRepository convergence
- <=3 milestones
- one failure model: partial/lost-response provisioning recovery
- no rename/archive/search redesign
```

## Goal

Make `apps.create({ name })` converge on one durable app/project and one managed repository across retries, partial provider outcomes, and lost responses.

## Why now / dependency

Depends on Task 61 discovery and Task 55 personal-workspace resolution. Task 63 can then build lifecycle actions on a stable public project resource.

## Required context

Read:

```text
tasks/25-natural-project-discovery-and-lifecycle.md
tasks/61-project-list-search-and-activity.md
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
apps/platform/src/apps/service.ts
apps/platform/src/github/client.ts
packages/db/src/schema/apps.ts
packages/db/src/schema/repositories.ts
packages/db/src/schema/idempotency.ts
```

## Current implementation / starting map

Verify current invariants before coding:

```text
unique(workspace_id, slug)
internal app UUID persisted before provider provisioning
managed repository name derived deterministically from internal app UUID
GitHub ensureRepository converges for one app UUID
```

## Locked decisions / invariants

```text
- ordinary MCP create requires creation intent such as name only;
- no public workspace_id, user_id, repository identity, or model-generated idempotency key;
- same-workspace canonical slug uniqueness remains the beta project identity rule;
- provider calls happen outside DB transactions;
- retries resume one durable app intent rather than allocate a second provider resource;
- archived same-slug conflict requires explicit user decision rather than silent reuse;
- optional REST Idempotency-Key may wrap the same path but is not required for correctness.
```

## Implementation decisions still open

```text
- exact DB conflict/upsert sequence after inspecting current schema;
- exact public recovery detail for accessible existing project;
- exact response-loss fixture implementation.
```

## Scope

### Expected to change

```text
apps/platform/src/apps/service.ts
apps/platform/src/apps/http.ts
apps/platform/src/apps/mcp.ts
apps/platform/src/github/client.ts only if focused convergence seam/tests need clarification
focused PostgreSQL/provider integration tests
canonical error details if required
```

### Do not change in this task

```text
rename/archive
search pagination
GitHub naming policy
workspace auth model
general idempotency framework
```

## External research questions

Only if current GitHub adapter semantics are unclear, verify the pinned GitHub API behavior needed to distinguish create/get/retry outcomes. Do not redesign around transport request IDs.

# Implementation playbook

## Milestone 1 — converge durable app intent by personal workspace + canonical slug

Resolve personal workspace, normalize name/slug once, create-or-resolve one app row under DB uniqueness, and classify new/existing/archived/inaccessible outcomes.

**Gate:** concurrent DB tests prove one durable app row.

## Milestone 2 — converge repository provisioning outside transaction

Use the stable internal app identity with `ensureRepository`, then upsert/verify the repository row. Retry partial states safely.

**Gate:** simulated provider success + local persistence failure recovers to one repository.

## Milestone 3 — public create + lost-response proof

Expose natural `apps.create({name})` and simulate response loss followed by the same user intent. Recovery must return the existing project without duplicate provider resources.

# Failure / recovery cases to implement

```text
app row exists, repository missing
provider repository exists, repository DB row missing
response lost after provider success
concurrent same-name create
archived same-slug project
provider timeout/unknown outcome
```

# Tests

```text
one app row
one managed repository
one repository record
retry returns same public app
no caller-generated opaque idempotency key required
```

Use a real GitHub fixture for final provider-duplication evidence when configured; mocked-only evidence is insufficient for final provider acceptance.

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Run configured GitHub recovery fixture separately and report skipped/unavailable accurately.

# Documentation impact

Update durable create/retry semantics in agent-interface/architecture docs if needed.

# Acceptance criteria

- [ ] ordinary create input contains no workspace/provider/idempotency plumbing;
- [ ] retries converge to one durable app;
- [ ] partial provider persistence resumes safely;
- [ ] lost-response retry creates no duplicate repository;
- [ ] archived conflict is explicit;
- [ ] REST/MCP use the same AppsService path;
- [ ] focused validation and `corepack pnpm check` are green;
- [ ] configured provider recovery evidence is reported accurately.

# Stop condition

Stop when project creation is duplicate-resistant without requiring the agent to manufacture retry tokens.

# Non-goals

```text
- No rename/archive.
- No generalized durable-intent framework.
- No GitHub repository rename.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
