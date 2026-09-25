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

Make `apps.create({ name })` converge on one durable app/project and one managed repository across concurrent requests, partial provider outcomes, and lost responses.

## Why now / dependency

Depends on Task 61 discovery and Task 55 personal-workspace resolution. Task 63 can then build lifecycle actions on a stable public project resource.

## Required context

Read:

```text
tasks/25-natural-project-discovery-and-lifecycle.md
tasks/61-project-list-search-and-activity.md
tasks/TEMPLATE.md engineering-quality gate
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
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
managed repository name is deterministic: project-<full internal app UUID>
GitHub repository row is unique per app
GitHubClient.ensureRepository GETs deterministic repository name before generation
GitHubClient.createRef already reconciles a 422 by re-reading the deterministic branch
```

Current gaps to fix rather than work around:

```text
- AppsService.create currently requires public workspace_id + caller idempotency_key;
- the current request idempotency table is therefore carrying product plumbing the ordinary agent should not generate;
- concurrent/lost-response template generation can still throw if `POST .../generate` succeeds elsewhere/unknown but the adapter does not re-read the deterministic repository after the failed/ambiguous POST;
- generic provider status such as 422 cannot be treated as proof that the repository exists because GitHub also uses 422 for validation/abuse failures.
```

Known-good repository patterns to reuse:

```text
- PostgreSQL unique(workspace_id, slug) as the local atomic claim;
- deterministic managed repository name from internal app UUID;
- provider calls outside DB transactions;
- provider reconciliation by re-reading stable provider coordinates;
- typed diagnostic context through enrichError rather than provider body leakage.
```

## Current external research — revalidate before implementation

GitHub's current REST contract relevant to this task:

```text
- repository/template creation returns 201 on creation;
- 422 is not a unique "already exists" signal; it can mean validation failure or abuse/spam protection;
- reference creation can return 409/422 and therefore must be reconciled by reading the desired ref rather than classifying the status alone;
- rate-limit/secondary-limit responses require respecting Retry-After/x-ratelimit-reset and bounded backoff; continuing tight retries can cause integration bans;
- GitHub recommends reducing concurrent mutative requests because content creation is subject to secondary limits.
```

Re-check current GitHub REST docs and pinned Octokit retry/throttling behavior before changing the adapter.

## Locked decisions / invariants

```text
- ordinary MCP create requires user intent such as name only;
- no public workspace_id, user_id, repository identity, branch/SHA, or model-generated idempotency key;
- same-personal-workspace canonical slug uniqueness remains the beta project identity rule;
- same active canonical slug is the natural retry/convergence key; duplicate same-slug projects are not silently created;
- durable local app identity exists before external repository provisioning;
- provider calls happen outside DB transactions;
- retries resume one durable app intent rather than allocate a second app/provider resource;
- managed repository identity/name is deterministic from app UUID and is never changed to make a retry easier;
- provider success with lost response is reconciled by GET/read of that deterministic identity before another conclusion is made;
- archived same-slug conflict requires explicit user decision rather than silent reuse;
- optional REST `Idempotency-Key` may provide HTTP replay convenience but is not required for domain correctness and cannot select a different durable app than the natural create semantics.
```

## Implementation decisions still open

```text
- exact conflict-aware insert/upsert sequence after inspecting current Drizzle/schema;
- whether the old public idempotency row is removed for apps.create or retained only for optional REST replay compatibility;
- exact canonical success/error detail when an accessible active same-slug app already exists;
- exact bounded provider reconciliation/polling after ambiguous template generation.
```

## Scope

### Expected to change

```text
apps/platform/src/apps/service.ts
apps/platform/src/apps/http.ts
apps/platform/src/apps/mcp.ts
apps/platform/src/github/client.ts convergence/reconciliation path
packages/protocol apps create schema/error details if required
focused PostgreSQL/provider-adapter integration tests
```

### Do not change in this task

```text
rename/archive
search pagination
managed GitHub naming policy
workspace auth model
general idempotency framework
GitHub repository rename/delete
```

## External research questions

Before coding inspect pinned Octokit plugins/source and current GitHub docs:

```text
1. Which network/5xx failures does the current Octokit retry plugin already retry, and which statuses are intentionally excluded?
2. For template generation, which failures are definitive no-side-effect versus ambiguous/possibly-created?
3. After a failed/ambiguous generate call, can GET of the deterministic repository identity be used as the reconciliation observation?
4. How should primary/secondary rate-limit Retry-After/reset signals interact with the existing throttling plugin rather than a second hand-written retry loop?
5. What permissions does the GitHub App require for template generation + refs, and are those already least-privilege in current configuration?
```

Do not redesign correctness around GitHub request IDs or provider-generated idempotency keys that are not part of the documented endpoint contract.

## Engineering proof obligations

Prove all applicable transitions:

```text
DB race:
  two concurrent apps.create({same name})
  → one app row / one app UUID

provider race:
  two ensureRepository calls for same app UUID
  → one private repository / same provider repository ID

lost provider response:
  template generation commits but caller observes transport failure
  → reconciliation GET finds/verifies repository
  → no second repository/app is created

local persistence failure:
  provider repository exists but repositories row write fails
  → next create/ensure reads same provider repository and converges one DB row

provider validation/rate-limit failure:
  422/403/429 with no matching deterministic repository
  → do not misclassify as success/existence
  → preserve app intent as recoverable provisioning state where appropriate

archived conflict:
  same slug is archived
  → no silent resurrection/reuse
```

Never hold a DB transaction open around GitHub calls.

# Implementation playbook

## Milestone 1 — converge durable app intent by personal workspace + canonical slug

### Deliverable

One natural create intent maps atomically to one app UUID before provider work.

### Implementation direction

```text
resolve personal workspace
→ normalize name/slug once through one canonical helper
→ attempt insert under unique(workspace_id, slug)
→ on conflict read/authorize the existing row
→ classify active existing retry versus archived conflict
```

Do not replace the DB uniqueness guard with `SELECT then INSERT` or an in-memory lock.

Remove required public `workspace_id` and `idempotency_key` from the ordinary MCP contract; adapt REST compatibility without creating a second domain path.

### Validate before continuing

Real PostgreSQL concurrent integration tests prove one app UUID and consistent public result.

**Gate:** provider code must not run until local convergence is proven.

## Milestone 2 — make `ensureRepository` truly convergent under race/unknown outcome

### Deliverable

The GitHub adapter can be called repeatedly/concurrently for one app UUID and either return the same verified repository or a truthful retryable/terminal provider error.

### Implementation direction

Use deterministic name + read-before-create + reconcile-after-failed-create:

```text
GET deterministic repo
→ if valid, continue
→ else POST template generation
→ if success, verify returned identity
→ if failure/timeout/422-like ambiguous conflict, GET deterministic repo again
    → if valid, converge
    → if absent, preserve/classify original provider failure
→ boundedly observe main branch readiness
→ ensure vibeeasy/dev without resetting an existing branch
```

Never interpret every 422 as "another request created it". Verify provider truth.

Respect current Octokit retry/throttling behavior; do not stack blind retries around it.

### Validate before continuing

Use deterministic provider fakes for application recovery and focused GitHub-adapter tests for create-conflict/unknown-outcome behavior. Simulate provider success followed by thrown response loss.

## Milestone 3 — public create + lost-response recovery proof

### Deliverable

`apps.create({ name })` through REST/MCP can be retried after the caller loses the first response and returns the same public app without duplicate provider resources.

### Implementation direction

The public response should make existing/converged success ordinary; agents should not need to interpret a provider provisioning state unless provisioning is genuinely incomplete.

### Validate before continuing

Use the actual AppsService + transport path and Task-53 deterministic retry scenario. Run the explicit real-GitHub fixture where configured to prove no duplicate managed repository.

# Failure / recovery cases to implement

```text
concurrent same-name create
app row exists, repository missing
provider repository exists, repository DB row missing
provider generate succeeds but response is lost
provider generate returns ambiguous failure and repo appears on reconciliation
422 validation/abuse with repo still absent
primary/secondary GitHub rate limit
main branch not ready within bounded deadline
archived same-slug project
```

# Tests

Required deterministic coverage:

```text
one app row under concurrent create
same public app returned on repeat/lost-response intent
one repository row after local persistence retry
ensureRepository verifies deterministic provider identity after ambiguous create
422-without-repo is not treated as success
existing vibeeasy/dev is never reset to main
no caller-generated opaque idempotency key required
REST/MCP use the same service path
```

Use a real GitHub fixture for final provider-duplication evidence when configured; mocked-only evidence is insufficient for the external endpoint contract. Normal `pnpm check` remains provider-independent.

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check:architecture
corepack pnpm check
```

Run the configured GitHub provider/cloud recovery fixture separately and report unavailable/failed accurately.

# Documentation impact

Update durable create/retry semantics in agent-interface/architecture docs if needed. Remove instructions telling ordinary agents to manufacture an idempotency UUID.

# Acceptance criteria

- [x] ordinary create input contains no workspace/provider/caller-idempotency plumbing;
- [x] concurrent/repeated create converges to one durable app UUID;
- [x] `ensureRepository` reconciles race/lost-response outcomes by deterministic provider identity rather than status guessing;
- [x] partial provider/local persistence resumes safely to one repository row/resource;
- [x] archived conflict is explicit and no branch/repository identity is silently reset;
- [x] REST/MCP use the same AppsService path;
- [x] focused validation and `corepack pnpm check` are green;
- [x] configured real-GitHub recovery evidence is reported accurately.

# Stop condition

Stop when project creation is duplicate-resistant and recoverable without requiring the agent to manufacture retry tokens.

# Non-goals

```text
- No rename/archive.
- No generalized durable-intent framework.
- No GitHub repository rename/delete.
- No unbounded provider retry loop.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- local atomic claim:
- provider reconciliation identity:
- DB/network transaction boundary:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
