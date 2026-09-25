# Task 91 — Production Source Transition and Deployment Intent

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: turn Project-level `production.deploy({ project_id })` intent into one durable deployment record whose trusted source transition is bound to the exact finalized development checkpoint SHA and whose resulting production SHA is reconciled after ambiguous GitHub outcomes.

```text
- DeploymentService + trusted GitHub source transition + PostgreSQL durable intent
- <=3 milestones
- one source-transition/lost-response reconciliation model
- no Workflow/build/publisher execution
```

## Goal

Make `production.deploy({ project_id })` select the current finalized Task-86 Project development checkpoint, durably claim one deployment/source-transition intent **before** GitHub mutation, merge exactly that checkpoint SHA into `main` without force/reset, reconcile ambiguous merge outcomes, and persist the exact resulting immutable production SHA.

## Why now / dependency

Depends on Tasks 86–90. Task 92 starts asynchronous execution only after the deployment intent has a verified exact production source SHA.

## Required context

Read:

```text
tasks/32-production-deployment-workflow.md
tasks/86-checkpoint-source-db-coherence.md
tasks/89-exact-source-d1-migrations.md
tasks/90-production-d1-binding-integration.md
tasks/TEMPLATE.md engineering-quality gate
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/deployments/service.ts
apps/platform/src/github/client.ts
current deployment schema/state/idempotency rows
```

## Current implementation / starting map

Current DeploymentService already models an exact `SourceRevision` and durable deployment row, but its old public create path accepts caller-selected SHA/idempotency plumbing.

Current GitHub adapter `mergeDevelopmentToMain(fullName)` merges the **moving branch name** `vibeeasy/dev` into `main`. That is insufficient for this task because a newer checkpoint can advance `vibeeasy/dev` after deploy intent selection.

Reuse current managed-repository identity, scoped GitHub App auth, and no-force source rules; replace only the transition seam necessary to merge an expected exact checkpoint SHA.

## Current upstream research — revalidate before implementation

GitHub REST `POST /repos/{owner}/{repo}/merges` currently supports:

```text
base: target branch name (`main`)
head: branch name OR exact commit SHA1
201: successful merge, response contains resulting merge commit
204: head already merged into base
409: merge conflict
404: base/head missing
422: validation failure or abuse/spam protection
```

GitHub Compare/Get-ref APIs can inspect exact commit ancestry/state after an ambiguous merge response.

Authoritative references:

```text
https://docs.github.com/en/rest/branches/branches#merge-a-branch
https://docs.github.com/en/rest/commits/commits#compare-two-commits
https://docs.github.com/en/rest/git/refs
```

## Locked decisions / invariants

```text
- public deploy intent is Project-level: ordinary input is `project_id`, not repo/branch/SHA/workspace/idempotency plumbing;
- deploy source is the current finalized Task-86 development checkpoint identity + its exact source SHA captured at intent creation;
- a later development checkpoint may advance `vibeeasy/dev`, but it must not change an already-created deployment intent's selected source;
- trusted GitHub transition merges the exact selected checkpoint SHA (`head=<sha>`), never whatever the branch head happens to be later;
- durable deployment/source-transition intent is claimed in PostgreSQL before the GitHub merge side effect;
- one Project cannot have two source-transition mutations racing against `main`; use durable active-transition state/constraint rather than a process mutex or IDE `ProjectCoordinator`;
- provider/source calls happen outside DB transactions;
- merge never force-resets/rebases/deletes history;
- GitHub `409` is a source conflict; `422` is not automatically "already merged";
- `201` response SHA is verified against current `main`; `204` requires resolving current `main` SHA and proving selected checkpoint is already contained;
- ambiguous timeout/disconnect after merge is reconciled by reading `main`/ancestry before retrying the merge;
- resulting production source SHA is the exact verified `main` SHA after incorporating the selected checkpoint; this can be a GitHub merge commit, not necessarily the development SHA;
- deployment intent stores selected development checkpoint/source SHA **and** resulting production SHA once verified;
- Task-89 migration bundle later comes from the resulting exact production SHA, not the mutable dev branch;
- same lost-response/retry of one deploy intent returns/resumes the existing deployment;
- a genuinely new redeploy of identical source, if product later needs it, requires explicit new product intent rather than accidental duplicate from transport retry;
- no caller-controlled `confirm`, `approved`, branch, SHA, or opaque idempotency UUID.
```

## Implementation decisions still open

```text
- exact durable deployment/source-transition states (`source_pending`, `source_transitioning`, `queued`, etc.) consistent with current deployment schema;
- exact PostgreSQL constraint/claim that permits at most one active source transition per Project;
- exact service-derived intent identity for distinguishing transport replay from a later deliberate redeploy;
- exact GitHub compare/ref helper shape and canonical source-conflict error details.
```

## Scope

### Expected to change

```text
DeploymentService intent/source-transition path
deployment schema/index/state fields only as needed for durable Project transition ownership
GitHub trusted source adapter exact-SHA merge/reconcile methods
protocol production.deploy input/result schemas (remove caller SHA/idempotency plumbing)
focused PostgreSQL + GitHub-adapter reconciliation tests
```

### Do not change in this task

```text
Cloudflare Workflow
build compute
D1 migration execution
publisher/health/activation
cancellation
IDE ProjectCoordinator
```

## External research questions

Before coding verify against current GitHub App permissions/API:

```text
1. Confirm `head=<exact commit SHA>` works for the managed private repository through the installed GitHub App.
2. What exact compare/status result proves selected checkpoint SHA is already contained in current `main` after a `204` or ambiguous response?
3. When main advances concurrently, how will VibeEasy distinguish "our selected SHA is now an ancestor of main" from a conflict/incorrect source transition?
4. What GitHub error/status is retryable/rate-limited versus terminal conflict/validation?
```

## Engineering proof obligations

Prove:

```text
- deploy reads one finalized current Project development checkpoint and stores its checkpoint ID/source SHA before GitHub mutation;
- durable active source-transition claim exists before provider call;
- provider call is `merge(base=main, head=<selected exact SHA>)`, not `head=vibeeasy/dev`;
- new checkpoint advancing dev branch after intent creation cannot change deployment source;
- two concurrent new deploy intents for one Project cannot both mutate `main` concurrently;
- `201` response is verified against remote main; `204` resolves main + proves selected SHA ancestor/contained;
- response lost after merge → retry inspects main/ancestry and converges without blindly issuing another merge first;
- source conflict leaves deployment in canonical terminal/recoverable source-conflict state and preserves both histories;
- GitHub merge succeeds but local DB update fails → retry can discover exact resulting main state and persist production SHA;
- no DB transaction spans GitHub calls;
- resulting exact production SHA cannot be changed by later branch movement;
- no public contract includes repository/branch/provider/SHA selection plumbing.
```

# Implementation playbook

## Milestone 1 — durable Project-level deployment/source-transition intent

### Deliverable

`production.deploy({project_id})` authorizes Project, resolves the current finalized development checkpoint, and claims/reuses one durable deployment intent containing the selected checkpoint identity + exact dev SHA before any GitHub mutation.

### Implementation direction

Use PostgreSQL uniqueness/active-transition state to serialize source transitions per Project. Do not hold row locks while calling GitHub. If another source transition is active, return/reuse the matching intent or a canonical in-progress/conflict result according to stored checkpoint identity.

### Validate before continuing

Barrier-synchronized Testcontainers tests prove one active transition per Project and same request replay converges.

**Gate:** no GitHub merge until durable intent/selected source is fixed.

## Milestone 2 — exact-SHA GitHub transition + reconciliation

### Deliverable

Trusted source adapter merges the exact selected checkpoint SHA into `main`, verifies resulting main SHA, and reconciles already-merged/ambiguous outcomes.

### Implementation direction

Conceptually:

```text
read selectedDevSha from durable intent
read/verify commit exists
POST merge {base:"main", head:selectedDevSha}
  201 → verify main ref == response/resulting SHA and selectedDevSha is contained
  204 → GET main + prove selectedDevSha is contained
  409 → canonical source conflict
  ambiguous transport failure → GET main/compare first; if selected SHA contained, converge; otherwise classify retry/unknown before any repeat merge
```

Do not merge the branch name. Do not force-update `main`.

### Validate before continuing

Adapter tests cover exact-SHA request, 201, 204, 409, 422, rate limit, timeout-after-commit, and newer dev branch after selection.

## Milestone 3 — persist exact production SHA + minimal public intent result

### Deliverable

Verified resulting main SHA is durably stored on the existing deployment intent and state advances to the point Task 92 can start orchestration.

### Implementation direction

Use generation/state compare in DB update so stale transition retries cannot overwrite a newer durable deployment state. Return only public deployment identity/status; no SHA unless current durable public contract intentionally exposes a provider-neutral source revision.

### Validate before continuing

Lost response after DB persistence returns the same deployment on retry; source SHA is immutable after transition completion.

# Prohibited shortcuts specific to this task

```text
- merge moving `vibeeasy/dev` branch after selecting a checkpoint;
- call GitHub merge before a durable deployment intent exists;
- generate caller idempotency UUID requirement;
- hold PostgreSQL transaction/row lock across GitHub request;
- blind retry merge after timeout without inspecting main ancestry;
- treat 422 as "already merged";
- force-update/reset/rebase `main` to selected source;
- use IDE `ProjectCoordinator` as deployment's durable source-transition lock;
- persist mutable branch name as sufficient deployment source.
```

# Failure / recovery cases to implement

```text
no finalized durable checkpoint
concurrent different deploy intents
new dev checkpoint after deploy intent selection
GitHub 201 merge
GitHub 204 already merged
GitHub 409 conflict
GitHub 422/rate limit
GitHub merge commits but response is lost
GitHub transition succeeds but DB production-SHA persistence fails
client response lost after durable intent ready
```

# Tests

```text
no raw branch/SHA/idempotency input
selected checkpoint fixed before provider call
exact SHA sent as merge head
moving dev branch cannot change selected source
one active source transition per Project
201/204 exact main SHA persisted
ambiguous merge reconciled by ancestry before retry
source conflict preserves history
provider calls outside DB transaction
lost-response retry returns same deployment
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check

# focused real GitHub exact-SHA merge/reconciliation fixture when configured
```

# Documentation impact

Update deployment source semantics in `docs/architecture.md` / `docs/agent-interface.md` only where the durable Project-level intent/exact-source contract changes current docs.

# Acceptance criteria

- [ ] Project-level deploy intent selects one finalized checkpoint before GitHub mutation;
- [ ] one durable source-transition intent exists before provider side effect;
- [ ] GitHub merges the selected exact SHA, never moving dev branch head;
- [ ] conflict/already-merged/ambiguous outcomes reconcile without force or blind retry;
- [ ] one exact immutable resulting production SHA is stored for the deployment;
- [ ] retries/lost responses converge to the same deployment intent;
- [ ] no public Git/repository/SHA/idempotency plumbing is required;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when durable exact-production-source deployment intent exists; do not execute Workflow/build/provider publishing.

# Non-goals

```text
- No Workflow execution.
- No build/publish/health/activation.
- No cancellation.
- No deployment scheduler.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- durable intent before provider side effect:
- exact-SHA merge/reconciliation:
- source-transition concurrency guard:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
