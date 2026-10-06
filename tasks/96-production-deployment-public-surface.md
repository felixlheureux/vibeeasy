# Task 96 — Production Deployment Observation Surface

**Priority:** P0
**Status:** Complete — 2026-10-05; no deployment or live migration.
**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)
**Depends on:** [95 — Production Candidate Health and Desired-Gated Activation](95-production-health-and-activation.md)
**Successor:** [255 — Workers KV Production Routing Cutover](255-workers-kv-production-routing-cutover.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: expose bounded current/history/step state for automatic production releases
[x] read-only production/deployment observation only
[x] no manual Deploy mutation
[x] no retry/cancel controls yet
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
PostgreSQL deployments + deployment steps
projects.desired_deployment_id
projects.active_deployment_id (control-plane-confirmed active deployment)
→ DeploymentService queries/mappers
→ shared REST/MCP contracts
→ agent/dashboard observation
~~~

Workflow/provider status is not queried to build ordinary public state.

## B. Known-good repository pattern

Reuse Projects authorization, bounded keyset pagination, canonical safe errors, shared contracts, compact MCP model-visible summaries and Task-249 semantic status presentation on the dashboard.

## C. State, race, and retry model

Reads are safe/retryable. History may change while paginating; use stable keyset `(created_at,id)` and first-seen/next-cursor semantics.

## D. Trust and data-boundary model

Public resource may expose VibeEasy deployment ID, high-level status, fixed steps, timestamps, current/desired indicators, production URL and safe error code/retryability. It omits Workflow IDs, WfP script names, D1 IDs, source-backup IDs, raw build/provider errors and customer SQL/source.

## E. External guarantees vs observations

No external provider guarantee is needed for ordinary reads. Product state comes from PostgreSQL.

## F. Configuration and constant ownership

History page/result bounds use existing quota/result policy. No polling interval belongs here.

## G. Applicable contract/developer rules

~~~text
public schemas → @vibeeasy/contracts
authorization/business query → DeploymentService
REST/MCP → same mapper/service
result bounds → application/public contract
~~~

## Goal

Let agents and humans observe automatic production release progress, per-step status, current production and bounded history without exposing internal orchestration/provider details.

## Why now / dependency

Production releases are automatic, so the primary public need is observation rather than a manual deploy action.

## Required context

~~~text
AGENTS.md
docs/agent-interface.md
docs/control-panel-frontend.md
tasks/91-production-source-transition-and-deployment-intent.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/95-production-health-and-activation.md
packages/contracts/src/**
deployment schema/service
~~~

## Current implementation / starting map

`workspace.checkpoint` creates deployment intent under Task 91. `DeploymentService` now exposes authorized read-only production, deployment inspection and history through shared REST/MCP resources. There is no normal public `production.deploy` mutation.

## Locked decisions / invariants

~~~text
- no manual production.deploy as normal public operation
- explicit checkpoint result may identify queued deployment
- provide current production, desired/latest release, deployment inspect and bounded history
- include fixed per-step statuses suitable for UI/agent reasoning
- public `queued/running/succeeded/failed/superseded/cancel_requested/cancelled/reconciling` only as actually implemented
- current/live derives from active pointer, not latest timestamp
- desired derives from desired pointer
- provider/Workflow/source internals omitted
- reads safe to retry
- history keyset bounded
~~~

## Resolved implementation decisions

~~~text
- MCP: production.inspect, deployments.inspect, deployments.list; projects:read
- REST: GET /v1/projects/:projectId/production, /deployments, /deployments/:deploymentId
- production resource embeds current/desired/latest; existing Project inspect is unchanged
- six ordered steps with status/timestamps and canonical safe code/retry fields
- default history 20, maximum 100, matching the existing Project list allocation
- read-only repeatable-read snapshot; microsecond-preserving (created_at,id) cursor
- checkpoint replay shares the public status mapper; no new DB enum or migration
~~~

## Scope

### Expected to change

~~~text
deployment public schemas/mappers
DeploymentService current/inspect/history queries
REST adapters
MCP read tools/model summaries
authorization/pagination/result tests
~~~

### May change if required

~~~text
Project inspect production summary
control-panel API/query types
~~~

### Do not change in this task

~~~text
manual deploy mutation
Workflow/provider logic
retry/cancel control
dashboard implementation (Task 102)
~~~

## External research questions

No material provider research required. Re-check current MCP tool-result conventions and current public status vocabulary before coding.

# Engineering proof obligations

~~~text
current != latest scenario → active pointer wins
desired != current scenario → both represented truthfully
failed/superseded new release → prior current remains visible
fixed step statuses → bounded/ordered
history pagination stable under new deployment insertion
authorization enforced for every read
no provider/source/internal IDs in output
~~~

# Implementation playbook

## Milestone 1 — canonical public deployment + step resources

Define bounded provider-neutral schemas and mapper from durable state.

## Milestone 2 — current/inspect/history service + REST/MCP

Implement one service path and compact MCP summaries with keyset history.

## Milestone 3 — contract/privacy/regression audit

Verify every field/status/retry hint against actual state machine and absence of old deploy mutation.

# Cross-cutting implementation rules

~~~text
- no manual deploy action
- no Workflow live lookup in ordinary reads
- no provider IDs/logs
- no OFFSET pagination
- no latest==current heuristic
~~~

# Failure / recovery cases to implement

~~~text
no production yet
queued desired first release
failed first release
current A + desired B
superseded deployment
reconciling deployment
history continuation under concurrent insert
~~~

# Tests

Real PostgreSQL integration plus REST/MCP contract tests; no provider network.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update agent interface/product docs: checkpoint queues release; production tools are observation/control, not deploy trigger.

# Acceptance criteria

- [x] no normal public deploy mutation remains;
- [x] current/desired/inspect/history reads exist through one service;
- [x] fixed step status is exposed compactly;
- [x] current production follows active pointer;
- [x] history is bounded/keyset stable;
- [x] no provider/source internals leak;
- [x] full gates pass.

# Stop condition

Stop when automatic releases are fully observable. Task 97 adds control/retry semantics.

# Non-goals

~~~text
- No deploy button/tool
- No provider diagnostics console
- No retry/cancel yet
~~~

# Completion report

Implemented shared strict resources, authorized DeploymentService observation, three GET routes and three read-only MCP tools. Production embeds confirmed current, desired and latest releases; six ordered steps expose durable status/timestamps and canonical safe error/retry hints. Checkpoint replay uses the same public status mapper. Platform receives the existing committed production domain through the configuration contract and regenerated Worker types.

Engineering evidence:

- Read-only repeatable-read authorization/pointer/row/step snapshots stay coherent across an independent concurrent activation writer. Current follows the confirmed active pointer; failed/superseded newer releases preserve prior production visibility. No provider/Workflow query or compute wake is needed.
- History uses descending `(created_at,id)` keysets, preserves PostgreSQL microseconds, fetches at most limit+1 releases and bounded fixed-step rows, and rejects cross-Project cursors. Default 20 / maximum 100 follows the existing Project list allocation.
- Query projections omit provider names/URLs, raw errors and source identities. Public errors come from durable phase settlement/retry safety. Every read uses existing Project membership authorization, including archived Projects and foreign deployment rejection.
- Modern and legacy SDK clients receive identical validated results through the canonical service, with usable IDs/flags/steps/cursors in content-only summaries. Catalog remains within the existing 2,048-byte instruction wire limit. Three new tools raise the compact manifest to 5,890 characters / 1,473 estimated tokens; explicit ceilings are 5,900 / 1,475.

Verification passed:

- `corepack pnpm check --summarize`: 26/26 tasks, 1,473 tests, including 378 Platform integration tests, 50 contracts tests and 291 root tests; tooling, architecture, lint, docs, configuration, runtime and local starter D1 proof passed.
- Eight new real-PostgreSQL observation tests cover empty/queued/failed production, distinct current/desired/latest, all implemented statuses, fixed steps, concurrent activation, microsecond pagination under insertion, authorization, privacy, REST/MCP parity and scope denial.
- `corepack pnpm eval:ax`: 14/14 scenarios, 29-tool guard, 56 calls and zero unsafe retries, including checkpoint-to-release observation.
- `git diff --check` passed.

Earlier gate failures were corrected without weakening behavior: catalog inventories/bounded-tool guards, lifecycle-only MCP fixture registration, generated Worker types, compact instructions, and the NodeNext JSON import attribute in the template registry now reached through authorization. An isolated sandboxed root run lacked localhost permission; its config fixture also saw a different quota while another gate was generating the same files. The unchanged isolated root suite and subsequent full gate both passed with localhost access; no timeout, retry or scheduling policy was changed.

Research: pinned Drizzle/MCP/Wrangler interfaces and current official [transaction configuration](https://orm.drizzle.team/docs/transactions), [PostgreSQL isolation](https://www.postgresql.org/docs/current/transaction-iso.html), [MCP tool results](https://modelcontextprotocol.io/specification/2025-11-25/server/tools), and [Wrangler types](https://developers.cloudflare.com/workers/wrangler/commands/) documentation were inspected. Snapshot guarantees are documented and concurrent behavior is observed in PostgreSQL; SDK result interoperability is observed in tests. No new provider guarantee is assumed.

Active architecture, agent-interface, code-architecture, configuration, testing and dashboard-boundary docs now describe the implemented surface. No manual Deploy, retry/cancel action, Workflow/provider mutation, dashboard implementation, deployment or live migration was added. Task 97 owns controls; Task 98 owns hosted acceptance; Task 102 owns dashboard integration.
