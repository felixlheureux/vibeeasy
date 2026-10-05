# Task 91 — Checkpoint-Derived Automatic Deployment Intent and Supersession

**Priority:** P0
**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)
**Depends on:** [236 — Checkpoint-Before-Idle Sandbox Retirement](236-checkpoint-before-idle-sandbox-retirement.md)
**Successor:** [92 — Durable Deployment Workflow and Step Orchestration](92-durable-deployment-workflow-orchestration.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: an explicit ready checkpoint atomically becomes the Project's latest desired production deployment
[x] source is exact checkpoint/DirectoryBackup, no GitHub
[x] no Workflow phase execution beyond start handoff
[x] one supersession/lost-start model
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Current checkpoint path after Tasks 234–236:

~~~text
explicit workspace.checkpoint
→ DevelopmentCheckpointService(reason=explicit/manual)
→ source backup + D1 dev snapshot
→ DevelopmentCheckpointLedger.finalize
→ projects.current_development_checkpoint_id
~~~

Target:

~~~text
same finalization transaction/domain boundary
→ ready checkpoint
→ create deployment(checkpoint_id)
→ set projects.desired_deployment_id
→ supersede older queued/not-started deployment(s)
→ commit

after commit
→ deterministic Workflow start through Task 250/92 seam
~~~

Automatic safety checkpoint reasons do not execute the release-intent branch.

## B. Known-good repository pattern

Reuse checkpoint caller reason, one short PostgreSQL transaction, Project/checkpoint same-project foreign keys, UUIDv7 public IDs, compare-and-set state, and post-commit external side effects.

Do not call Workflow from inside the checkpoint DB transaction.

## C. State, race, and retry model

~~~text
explicit checkpoint finalization first call
→ checkpoint ready + one deployment row + desired pointer commit together

checkpoint response lost after commit
→ same checkpoint intent replay finds ready checkpoint
→ finds/returns same deployment for checkpoint
→ does not create another release

new explicit checkpoint B
→ new deployment B
→ desired pointer B
→ older queued/not-started A → superseded

A already running
→ do not fabricate cancellation/rollback
→ A observes no longer desired at next phase gate
→ A cannot activate

Workflow start response lost
→ deterministic deployment Workflow ID reconciled separately
~~~

## D. Trust and data-boundary model

Deployment source identity is internal checkpoint ID + source-backup provenance. Caller supplies only Project and optional checkpoint message through existing workspace.checkpoint. No SHA, Workflow ID, provider identity or idempotency UUID becomes public input.

## E. External guarantees vs observations

No GitHub/provider source transition exists. Workflow create/get semantics come from Task 250 and are invoked only after product intent commits.

## F. Configuration and constant ownership

No new timeout. Deployment supersession is correctness policy, not config. Queue/execution caps belong to Task 81.

## G. Applicable contract/developer rules

~~~text
checkpoint durability → DevelopmentCheckpointService/Ledger
release intent → deployment domain + PostgreSQL
source truth → checkpoint/source backup
Workflow start → Task-250 narrow control seam
public MCP consequence → workspace.checkpoint becomes PRODUCTION_WRITE once automatic release is live
~~~

## Goal

Make an explicit durable checkpoint the single product action that saves development state and declares that exact state as the latest desired production release.

## Why now / dependency

Automatic safety checkpoints mean 'every checkpoint deploys' would be unsafe. The existing checkpoint reason seam provides the exact distinction needed: explicit/manual release checkpoint versus internal recovery checkpoint.

## Required context

~~~text
AGENTS.md
docs/agent-interface.md
docs/code-architecture.md
tasks/234-reusable-development-checkpoint-service.md
tasks/235-durable-automatic-checkpoint-scheduler.md
tasks/236-checkpoint-before-idle-sandbox-retirement.md
tasks/250-cloudflare-long-running-operation-workflow-foundation.md
apps/platform/src/ide/development-checkpoint-service.ts
apps/platform/src/ide/development-checkpoints.ts
apps/platform/src/ide/mcp.ts
apps/platform/src/deployments/service.ts
packages/db/src/schema/deployments.ts
packages/db/src/schema/projects.ts
packages/db/src/schema/development-checkpoints.ts
~~~

## Current implementation / starting map

`DeploymentService.create()` currently accepts caller-selected SourceRevision + idempotency key and stores only sourceSha. `execute()` runs inline. Those are stale pre-checkpoint/provider assumptions and must not define the new public release path.

## Locked decisions / invariants

~~~text
- explicit workspace.checkpoint is the normal production-release trigger
- automatic idle/max-age/pre-retirement checkpoints never create deployment
- deployment references exact ready checkpoint
- one checkpoint produces at most one deployment intent
- one Project has one desired deployment pointer
- newer explicit checkpoint supersedes older queued/not-started deployment
- running deployment is not blindly rolled back; it loses activation eligibility when no longer desired
- checkpoint durability remains valid even if Workflow start fails
- Workflow start occurs after DB commit and is reconciled by deterministic instance ID
- no caller SHA/idempotency/provider/Workflow fields
- MCP description/result/consequence must truthfully disclose automatic production release
~~~

## Implementation decisions still open

~~~text
- exact deployment status/phase enum split with Task 92
- exact `projects.desired_deployment_id` FK and same-Project constraint
- whether `deployments.source_checkpoint_id` alone is authoritative or a source-backup/SHA provenance copy is stored for diagnostics
- exact service result addition allowing workspace.checkpoint to report queued deployment public ID/status
~~~

Prefer normalized checkpoint relation; do not duplicate source SHA merely because old schema did.

## Scope

### Expected to change

~~~text
deployment/project schema + migration
DevelopmentCheckpointService/Ledger release hook
DeploymentService intent/supersession methods
workspace.checkpoint contract/MCP summary/consequence metadata
post-commit Workflow-start seam
PostgreSQL concurrency/replay tests
~~~

### May change if required

~~~text
public checkpoint result to include deployment ID/status
agent-interface/docs
control-panel query invalidation/event hints
~~~

### Do not change in this task

~~~text
Workflow phase implementation
build/D1/publish/activation
automatic safety checkpoint scheduling
manual Deploy endpoint
~~~

## External research questions

1. Confirm current Task-250 deterministic Workflow start semantics before wiring the post-commit handoff.
2. Audit all checkpoint reasons and ensure only explicit/manual release reason is publicly reachable.
3. Determine the narrowest public checkpoint result needed for an agent to tell the user release was queued.

# Engineering proof obligations

~~~text
explicit checkpoint
→ ready checkpoint + deployment + desired pointer commit atomically

automatic checkpoint
→ ready checkpoint only

same explicit checkpoint intent replay
→ same deployment

checkpoint A queued, checkpoint B explicit
→ A superseded, B desired

A running, B becomes desired
→ A cannot later activate

DB commit succeeds, Workflow create response lost
→ checkpoint/deployment truth retained
→ deterministic Workflow reconciliation possible

Workflow unavailable
→ checkpoint still succeeds as durability
→ deployment remains queued/start-pending/reconcilable
~~~

# Implementation playbook

## Milestone 1 — checkpoint-linked deployment schema + desired pointer

Add same-Project checkpoint/deployment relationship, unique checkpoint→deployment invariant, desired deployment pointer, and superseded terminal state as needed.

## Milestone 2 — explicit-checkpoint atomic release intent

Extend the checkpoint application service so only the explicit release reason creates/advances desired deployment in the same DB commit/finalization boundary. Update public semantics truthfully.

## Milestone 3 — post-commit deterministic Workflow handoff

Start/reconcile one Workflow after commit. Inject lost response and concurrent explicit checkpoints; no duplicate deployment/Workflow may result.

# Cross-cutting implementation rules

~~~text
- no Workflow call in DB transaction
- no GitHub
- no caller idempotency UUID
- no deploy from automatic safety checkpoint
- no old deployment activation after desired pointer moved
- no false checkpoint failure merely because production handoff is delayed after durable commit
~~~

# Failure / recovery cases to implement

~~~text
checkpoint finalize response lost
deployment row insert conflict/replay
two explicit checkpoints finalize close together
Workflow start fails definitively
Workflow create commits but response lost
older Workflow already running when superseded
~~~

# Tests

Use real PostgreSQL transactions/constraints and real Task-250 Workflow start behavior where material. Checkpoint integration tests must prove automatic reasons do not deploy.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:worker
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update agent-interface/product docs: explicit checkpoint now means save + release; automatic checkpoints remain recovery-only.

# Acceptance criteria

- [ ] explicit checkpoint creates one checkpoint-linked deployment automatically;
- [ ] safety checkpoints create none;
- [ ] desired deployment pointer and supersession are atomic;
- [ ] same checkpoint replay cannot duplicate release;
- [ ] running superseded deployment cannot activate;
- [ ] Workflow handoff is post-commit and deterministic;
- [ ] workspace.checkpoint contract truthfully exposes production consequence;
- [ ] focused/full gates pass.

# Stop condition

Stop when automatic release intent creation is durable and supersession-safe. Do not implement deployment phases.

# Non-goals

~~~text
- No manual Deploy mutation
- No GitHub
- No build/D1/publish
- No automatic safety-checkpoint deployment
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- checkpoint/release atomicity:
- desired/supersession state:
- Workflow handoff:
- public consequence update:
Research:
Tests:
Failure/recovery evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
