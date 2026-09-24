# Task 96 — Production Deployment Public Surface

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: expose the now-durable production deployment model through one bounded provider-neutral REST/MCP surface.

```text
- protocol schemas + DeploymentService adapters/history queries
- <=3 milestones
- one authorization/bounded-result failure model
- no provider orchestration changes
```

## Goal

Expose app-level production deploy/status/history semantics without Git/SHA/Workflow/Cloudflare plumbing and with truthful consequence/retry metadata.

## Why now / dependency

Depends on Tasks 91–95. Task 97 adds cancellation behavior without changing the rest of the public deployment resource.

## Required context

Read:

```text
tasks/32-production-deployment-workflow.md
tasks/91-production-source-transition-and-deployment-intent.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/95-production-health-and-activation.md
docs/agent-interface.md
Task-40 typed tool registry/manifest
current deployment protocol/http/mcp files
```

## Current implementation / starting map

Reuse one DeploymentService application path. Public resources must map durable product state, not Workflow/provider state.

## Locked decisions / invariants

```text
- normal deploy input is app-level intent, not repository/branch/SHA/provider IDs;
- deploy is asynchronous/durable and returns deployment identity/status;
- deploy consequence is PRODUCTION_WRITE;
- status/history are READ and bounded/paginated;
- previous production preservation/failure truth is visible at product level;
- provider/workflow/account/version IDs stay internal;
- no confirm/approved boolean represents human approval;
- raw source SHA is not required for ordinary agent interaction.
```

## Implementation decisions still open

```text
- exact naming: production.status vs deployments.inspect, production.history vs deployments.list;
- exact public safe error/phase summary;
- exact cursor/default limits.
```

## Scope

### Expected to change

```text
packages/protocol deployment schemas
apps/platform deployment HTTP/MCP adapters
bounded history/status queries/mappers
Task-40 manifest/contract tests
```

### Do not change in this task

```text
Workflow/build/publisher/activation internals
cancellation semantics
maintenance reconciliation
```

# Implementation playbook

## Milestone 1 — canonical public deployment resource/status mapper

Define provider-neutral fields such as id/app_id/status/timestamps/production_url/current/safe error. Remove internal IDs from normal public result.

**Gate:** normalized contract tests prove prohibited fields absent.

## Milestone 2 — deploy + inspect/status adapters

Wire app-level `production.deploy` to Task-91 durable intent/service and expose durable status through both REST/MCP.

**Gate:** authorization and consequence/retry metadata tests pass.

## Milestone 3 — bounded history/list

Add authorized ordered pagination using canonical bounded-result conventions.

# Failure / recovery cases to implement

```text
inaccessible app/deployment
invalid cursor
failed deployment safe error mapping
reconciling/unknown activation state
```

# Tests

```text
no Git/SHA/provider inputs
no provider/workflow IDs in results
PRODUCTION_WRITE/read metadata truthful
history authorized/bounded
REST/MCP same service semantics
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

# Documentation impact

Update agent-interface/architecture docs for final public deployment vocabulary/semantics.

# Acceptance criteria

- [ ] app-level deploy/status/history surface exists;
- [ ] no ordinary Git/SHA/provider/Workflow plumbing is public;
- [ ] results are bounded and provider-neutral;
- [ ] consequence/retry metadata is truthful;
- [ ] REST/MCP share one DeploymentService path;
- [ ] no fake approval field exists;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when deployment public API is complete except cancellation; do not alter provider execution.

# Non-goals

```text
- No cancellation in this task.
- No provider internals in public results.
- No custom domains/canary controls.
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
