# Task 25 — Natural Project Discovery and Lifecycle

**Priority: P0 — required for arbitrary-agent usability**

## Goal

Make projects discoverable and manageable in natural product terms, without workspace IDs, provider/source details, hidden current-project state, or caller-generated opaque retry tokens in the ordinary MCP path.

After this task an agent can satisfy:

```text
show my projects
find my CRM
continue yesterday's project
create a customer tracker
rename this project
archive this project
```

through one `AppsService` business path shared by REST and MCP.

---

# Required context

Read before editing:

- `docs/agent-interface.md`
- `docs/code-architecture.md`
- `docs/testing.md`
- `docs/task-authoring.md`
- `docs/external-dependency-research.md`
- Task 24 implemented personal-workspace resolver
- Task 38 canonical schemas/result behavior
- Task 40 internal/public separation if already implemented

Inspect current code first.

---

# Current implementation / starting map

## Inspect first

```text
apps/platform/src/apps/service.ts
apps/platform/src/apps/http.ts
apps/platform/src/apps/mcp.ts
apps/platform/src/github/client.ts
packages/db/src/schema/apps.ts
packages/db/src/schema/idempotency.ts
packages/db/src/schema/repositories.ts
packages/db/src/schema/workspaces.ts
packages/protocol/src/**
apps/platform/tests/apps.integration.test.ts
apps/platform/tests/mcp-tools.test.ts
```

Use post-Task-41 paths if tests moved.

## Current concrete state

Today:

```text
AppsService.list(actor, workspace_id)
AppsService.create(actor, { workspace_id, name, idempotency_key })
AppResource exposes workspace_id
apps table has unique(workspace_id, slug)
GitHub repository identity is deterministic from internal app UUID
GitHubClient.ensureRepository(appId, name) is convergent/idempotent by repository name
```

The existing durable ingredients are important:

```text
canonical app UUID is persisted before provider provisioning
(workspace_id, slug) is already unique
provider repository name = app-<internal-app-uuid>
ensureRepository() retrieves/reuses the repository if it already exists
```

This means ordinary MCP create does **not** need to manufacture a random idempotency token to prevent duplicate provider resources.

---

# Current retry/idempotency research — 2026-09-23

Current MCP protocol/request IDs are transport correlation identifiers. Do not assume a host will replay the same durable request identity after response loss unless current authoritative protocol/client evidence explicitly proves that behavior.

Therefore VibeEasy create correctness must not depend on JSON-RPC/MCP request IDs or model compliance.

## Preferred service-owned create semantics

Use VibeEasy's own durable project identity and existing uniqueness/provider convergence:

```text
authenticated principal
→ resolve personal workspace internally
→ normalize name → canonical slug
→ attempt/find durable app row under unique(workspace_id, slug)
→ one stable internal app UUID owns the intent
→ converge GitHub ensureRepository(appId)
→ converge repository row
→ return public app
```

A retry after response loss with the same canonical name/slug therefore finds/resumes the same durable app instead of allocating a second app/provider resource.

This works because the current product already forbids two apps with the same slug in one workspace.

If a later product permits same-slug duplicates, this strategy must be revisited; do not generalize beyond the current invariant.

## REST idempotency

REST may retain/support an optional conventional `Idempotency-Key` for advanced programmatic callers if useful, but the **business service must remain correct without it**.

Do not keep `idempotency_key` as a required MCP input merely because the existing `idempotency_keys` table exists.

The existing idempotency table can continue serving operations that genuinely need caller/operation tokens elsewhere; do not delete it globally in this task.

---

# Locked decisions / invariants

1. Personal/default workspace comes from Task 24 server-side resolution.
2. `app_id` remains the stable explicit selector after project selection.
3. No hidden mutable `current_app_id` in auth/MCP/session state.
4. Ordinary project resources omit `workspace_id`, provider IDs, repository/branch/SHA/runtime identities.
5. Search is PostgreSQL lexical/name search only.
6. Create correctness does not depend on model-generated random idempotency keys.
7. Existing same-workspace canonical slug uniqueness remains the beta project-identity conflict rule.
8. GitHub repository name does not change on project rename.
9. Archive is logical/convergent; Task 34 owns delayed destructive cleanup.
10. REST and MCP use the same AppsService semantics.

## Implementation decisions still open

- exact cursor encoding;
- exact case-insensitive search operator/index after inspecting PostgreSQL query needs;
- whether archived projects can be unarchived in this task if implementation is trivial;
- exact activity events beyond the locked minimum below.

---

# Expected touch points

## Expected to change

```text
packages/db/src/schema/apps.ts
packages/db/migrations/**
packages/protocol/src/apps.ts (or final Task-38 equivalent)
apps/platform/src/apps/service.ts
apps/platform/src/apps/http.ts
apps/platform/src/apps/mcp.ts
apps integration/MCP tests
```

## May change if required

```text
apps/platform/src/github/client.ts only to expose/clarify convergence behavior, not redesign it
canonical error definitions for structured conflicts
Task-24 personal workspace service/resolver import/composition
```

## Do not change in this task

```text
GitHub repository naming/renaming policy
workspace auth model
Sandbox lifecycle
preview routing
deployment semantics
provider purge
semantic/vector search
```

---

# Implementation playbook

## Milestone 0 — verify prerequisites and current provider convergence

### Deliverable

Confirm:

```text
Task 24 exposes one personal-workspace resolver
Task 38 protocol schemas exist
Task 40 public/internal app context exists if implemented
apps_workspace_slug_unique still exists
GitHub ensureRepository is deterministic/idempotent by app UUID
```

Add/retain a focused GitHub-client test proving repeated `ensureRepository` for one app UUID converges rather than creating another repository.

### Gate

Do not redesign create retry semantics until those invariants are verified in current code.

---

## Milestone 1 — add lifecycle/activity database fields

### Deliverable

Add:

```text
last_activity_at NOT NULL
archived_at NULL
```

with appropriate defaults/backfill for existing rows.

Define the activity policy in code/tests:

Advance on at least:

```text
app creation
rename
checkpoint success
production deployment intent/success when those calls exist
meaningful workspace open/ensure only if the product deliberately counts it
```

Do not advance for passive list/search/status polling.

Add only indexes required for recent listing/search.

### Gate

Migration + DB integration tests pass before service contract changes.

---

## Milestone 2 — implement internal personal-project query boundary

### Deliverable

`AppsService` can derive the principal's personal workspace through Task 24 and query accessible apps without public `workspace_id`.

Preferred internal shape:

```text
resolvePersonalWorkspace(principal)
→ internal workspace ID
→ AppsService list/search/create
```

Do not duplicate personal-workspace SQL in REST/MCP.

### Gate

Service tests prove inaccessible users cannot list/search another user's apps before public adapters change.

---

## Milestone 3 — natural bounded list + cursor

### Deliverable

Implement:

```text
apps.list({ limit?, cursor?, include_archived? })
```

with no workspace argument.

Default ordering:

```text
last_activity_at DESC
id DESC (or another stable unique tie-breaker)
```

Cursor must encode the ordering boundary, not an array offset that becomes unstable as activity changes.

Return canonical bounded page metadata from Tasks 38/40.

### Tests

```text
no workspace input
only accessible apps
stable pagination with equal activity timestamps
archived excluded by default
bounded default/max
```

### Gate

List works through service + REST + MCP before search is added.

---

## Milestone 4 — natural PostgreSQL project search

### Deliverable

Implement:

```text
apps.search({ query, limit?, cursor?, include_archived? })
```

Requirements:

```text
case-insensitive name/slug lexical matching
personal accessible apps only
bounded results
stable deterministic ordering
no count/name leakage from inaccessible workspaces
```

Prefer simple PostgreSQL operators/indexing appropriate to the actual query. Do not add pgvector/trigram infrastructure unless ordinary case-insensitive matching demonstrably requires it; exact/prefix/substring behavior should be explicit in tests.

### Gate

Authorization and pagination tests pass before create is redesigned.

---

## Milestone 5 — redesign create around durable app identity, not caller token

### Deliverable

Target MCP input:

```json
{ "name": "Customer Tracker" }
```

No:

```text
workspace_id
user_id
idempotency_key
repository identity
```

### Preferred algorithm

1. Resolve personal workspace.
2. Normalize/validate name and canonical slug with one shared helper.
3. In PostgreSQL, create or resolve the durable app row under the existing unique `(workspace_id, slug)` constraint.
4. Distinguish:
   - new app row;
   - existing accessible same-slug app representing the same canonical project slot;
   - impossible/inaccessible conflict.
5. Call `ensureRepository(internalAppId, currentAppName)` **outside the DB transaction**.
6. Upsert/verify the repository row for that app.
7. Return the same public app for repeated same-slug create attempts.

### Important semantics

Because same-workspace slug uniqueness already prohibits two distinct apps with the same canonical slug, retry recovery may safely converge on that existing project slot.

Do not silently dedupe a materially different canonical slug/name to another app.

If an existing same-slug project is archived, choose and test one explicit policy:

```text
return structured archived conflict requiring user decision
```

is preferred over silently unarchiving/reusing it.

### Lost-response proof

Simulate:

```text
app row created
repository provisioned or provisioning begun
response lost
same create intent retried without opaque token
```

Verify:

```text
one app row
one GitHub repository
one repository record
retry/recovery returns the existing app
```

Also test:

```text
DB app row exists, repository missing
→ retry resumes provisioning

provider repo exists, repository DB row missing
→ retry reconciles same repo identity
```

### REST

Optional `Idempotency-Key` may add transport semantics, but it must wrap the same convergent business path and is not required for correctness.

### Gate

Do not add rename/archive until response-loss create recovery is proven in integration tests.

---

## Milestone 6 — canonical public project resource

### Deliverable

Project summaries/results expose only useful product fields, e.g.:

```text
id
name
created_at
last_activity_at
archived_at/status where relevant
```

No:

```text
workspace_id
user_id
GitHub repository
branch/SHA
Sandbox/D1/provider/internal UUID
```

If Task 40 already split internal authorized app state from public resources, reuse that mapper. Do not rebuild a parallel DTO path.

### Gate

Normalized contract tests prove prohibited internal/provider fields are absent.

---

## Milestone 7 — rename

### Deliverable

```text
apps.rename({ app_id, name })
```

Uses the same normalization/slug helper as create.

Requirements:

```text
authorize app
workspace slug uniqueness
stable app_id
GitHub repo unchanged
activity advances only on real change
repeating the same final name converges successfully
```

Do not rename provider resources.

### Gate

Conflict/idempotency tests pass before archive.

---

## Milestone 8 — logical archive

### Deliverable

```text
apps.archive({ app_id })
```

is convergent/idempotent.

Archived app:

```text
excluded from normal list/search
cannot begin new normal development work unless explicitly restored/policy says otherwise
retains source/provider resources
```

Do not synchronously delete GitHub/Sandbox/D1/production resources.

If unarchive is not trivial, leave it out and let archived conflict/error guide the user.

### Gate

Repeated archive calls succeed semantically and no provider deletion occurs.

---

## Milestone 9 — update MCP descriptions and REST parity

Descriptions should teach:

```text
search/list before creating when user references an existing project
cold project ≠ missing project
workspace.ensure recovers selected app
app_id is explicit after selection
```

Do not mention workspace IDs/provider IDs/idempotency internals.

REST routes follow the existing `/v1/apps` resource style and the same AppsService behavior.

---

## Milestone 10 — docs + full verification

Update `docs/architecture.md` for implemented natural project ownership/lifecycle semantics. Update `docs/agent-interface.md` only if implementation changes a durable principle.

---

# Verification ladder

Run focused DB/service tests after each milestone, then:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Run configured provider/cloud recovery coverage when the create lost-response fixture requires real GitHub evidence; mocked-only provider duplication evidence is insufficient for final acceptance.

---

# Acceptance criteria

- normal list/search/create requires no workspace ID;
- public project resources omit workspace/provider/source identity;
- MCP `apps.create` requires only creation intent such as `name`;
- service correctness does not depend on model-generated idempotency keys or MCP request IDs;
- response-loss/retry create converges to exactly one app and one managed repository;
- partial app/provider provisioning resumes safely;
- bounded recent list + search exist with stable cursor behavior;
- activity ordering changes only on defined meaningful events;
- rename preserves stable app/provider identity;
- archive is logical/convergent and performs no synchronous provider purge;
- `app_id` stays explicit after resource selection;
- no hidden current-project session state exists;
- REST/MCP share one service/business path;
- no vector/search infrastructure or generic idempotency framework is introduced;
- `corepack pnpm check` is green.

# Stop condition

Stop when all acceptance criteria are proven, create lost-response recovery is demonstrated, docs match implementation, and no Task-26 guidance or Task-34 destructive cleanup work is included.

Do not continue into Task 26 automatically.

# Non-goals

- No repository-content search.
- No semantic/vector project search.
- No GitHub repository rename.
- No team workspace UX.
- No hidden current app.
- No synchronous provider purge.
- No generalized durable-intent framework.

# Completion report

Report:

```text
Implemented:
Research:
- current MCP retry/request-identity conclusion
- existing DB/provider convergence used
Tests:
- DB/service
- MCP/REST
- lost-response create
- pnpm check
Provider evidence:
- duplicate-provider recovery result
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
