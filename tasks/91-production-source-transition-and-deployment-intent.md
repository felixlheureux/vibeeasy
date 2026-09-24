# Task 91 — Production Source Transition and Deployment Intent

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: turn app-level production deploy intent into one durable deployment record bound to one exact immutable production source SHA.

```text
- DeploymentService + trusted GitHub source transition + PostgreSQL intent
- <=3 milestones
- one source-transition/lost-response failure model
- no build/workflow/publisher execution
```

## Goal

Make `production.deploy({ app_id })` resolve the latest durable development checkpoint through trusted source policy, advance/merge it to production source safely, resolve one exact SHA, and persist one durable deployment intent for that SHA.

## Why now / dependency

Depends on project/checkpoint work and Task 90. Task 92 executes the durable intent asynchronously.

## Required context

Read:

```text
tasks/32-production-deployment-workflow.md
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
current DeploymentService/schema
current GitHub source/checkpoint adapter
```

## Current implementation / starting map

Inspect existing deployment schema/status/idempotency fields and Task-22 deployment domain seams. Preserve existing exact-SHA/durable-intent concepts where already correct.

## Locked decisions / invariants

```text
- public deploy intent is app-level, not repository/branch/SHA plumbing;
- only durable checkpointed source can deploy;
- trusted GitHub adapter owns development→production source transition;
- merge/conflict never force-resets or loses history;
- exact immutable resulting SHA is persisted once;
- provider/source transition happens outside DB transaction where required;
- lost-response retry converges to the same deployment intent;
- no fake confirm/approved boolean.
```

## Implementation decisions still open

```text
- exact merge/fast-forward policy supported by current managed Git history;
- exact durable intent identity/retry key derived by service rather than caller;
- exact canonical source-conflict error details.
```

## Scope

### Expected to change

```text
DeploymentService/source adapter
GitHub trusted source-transition method
deployment DB intent/state tests
protocol input/result for production.deploy intent only if needed
```

### Do not change in this task

```text
Cloudflare Workflow
build compute
D1 migration execution
publisher/health/activation
cancellation
```

# Implementation playbook

## Milestone 1 — trusted durable source transition

Authorize app, require durable checkpoint, advance/merge managed development source into production source using trusted GitHub adapter, and fail cleanly on merge conflict without force-reset.

**Gate:** source conflict/history preservation tests pass.

## Milestone 2 — exact SHA + durable deployment intent

Resolve exact resulting production SHA and persist/reuse one deployment intent. No mutable branch reference may be sufficient after this point.

**Gate:** concurrent/retried intent tests produce one exact durable deployment.

## Milestone 3 — public intent result

Expose app-level production deploy intent/result through existing service path only far enough to return durable deployment identity/status; Task 96 finalizes full public surface later.

# Failure / recovery cases to implement

```text
no durable checkpoint
merge/source conflict
GitHub transition succeeds but DB persistence fails
response lost after intent persisted
concurrent same deployment intent
```

# Tests

```text
no raw branch/SHA input
exact SHA persisted
lost-response retry returns same deployment
source conflict preserves both histories
provider/source calls outside transaction
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

# Documentation impact

Update deployment source semantics only if durable docs were previously different.

# Acceptance criteria

- [ ] app-level deploy intent requires durable checkpointed source;
- [ ] trusted source transition preserves history and fails cleanly on conflict;
- [ ] one exact immutable SHA owns the deployment intent;
- [ ] retries/lost response converge to one deployment;
- [ ] no public Git/repository plumbing is required;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when durable exact-source deployment intent exists; do not execute builds/provider publishing.

# Non-goals

```text
- No Workflow execution.
- No build/publish/health/activation.
- No cancellation.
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
