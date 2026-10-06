# Task 98 — Automatic Production Release Cloud Acceptance — Complete

**Priority:** P0
**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)
**Depends on:** [97 — Deployment Retry and Cancellation Semantics](97-deployment-cancellation-semantics.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: prove real explicit-checkpoint → automatic production release end to end
[x] real Cloudflare Workflow + D1 + Sandbox build + WfP + routing
[x] no new product feature
[x] <=3 scenario milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
public MCP/REST checkpoint
→ exact durable checkpoint
→ automatic deployment intent
→ Workflow queue/steps
→ clean build
→ persistent production D1 + migration
→ immutable WfP candidate
→ health
→ desired-gated durable activation intent
→ single-writer KV route update
→ eventual serving-plane convergence
→ exact inspect-first recovery after unknown write outcome
→ PostgreSQL active confirmation
→ production URL
~~~

## B. Known-good repository pattern

Reuse existing explicit cloud-test preflight, fixture ownership/cleanup, safe diagnostics, public API entry, bounded polling with absolute deadlines and direct runtime/provider proof where needed.

## C. State, race, and retry model

Scenarios must inject at least one response-loss/unknown boundary and one supersession race. Tests observe durable product state; they do not synchronize on Cloudflare dashboard lag.

## D. Trust and data-boundary model

Safe evidence includes public Project/deployment IDs, step/status, release marker and correlation IDs. No source body, SQL, token, provider UUID/script/Workflow ID is emitted as ordinary test output.

## E. External guarantees vs observations

Use real current Cloudflare account primitives. A skipped/unconfigured provider scenario is not a pass.

## F. Configuration and constant ownership

Cloud test targets are explicit non-production coordinates. Scenario deadlines are acceptance bounds, not product timeout changes.

## G. Applicable contract/developer rules

~~~text
entry → public product checkpoint operation
state → public deployment observation
provider diagnostics → internal fixture only
cleanup → exact fixture ownership
~~~

## Goal

Prove that a user/agent checkpoint automatically and safely releases a real Cloudflare-hosted production application, while automatic safety checkpoints do not deploy and newer checkpoints supersede stale queued work.

## Why now / dependency

This closes Phase I/J by exercising the actual Cloudflare primitives and the product semantics introduced by the rewritten tasks.

## Required context

~~~text
AGENTS.md
docs/testing.md
docs/architecture.md
tasks/31-production-d1-and-migrations.md
tasks/32-production-deployment-workflow.md
tasks/88-97
tasks/255-workers-kv-production-routing-cutover.md
current cloud test/preflight/cleanup helpers
~~~

## Current implementation / starting map

Old acceptance assumed a public deploy request, Git source and lost-response replay of that mutation. Replace with explicit checkpoint as the production trigger and DirectoryBackup source provenance.

## Locked decisions / invariants

~~~text
- acceptance begins through public explicit checkpoint, never direct DeploymentService/provider calls
- automatic safety checkpoint creates no deployment/provider production work
- exact checkpoint source marker appears in production; uncheckpointed change does not
- one Project production D1 persists across releases
- development DB rows are absent from production
- newer explicit checkpoint can supersede stale queued release
- broken/superseded release never changes active pointer
- production migration fixture respects forward-compatible beta migration policy
- retry control reuses same deployment/provider identities
- provider/Workflow IDs remain non-public
- cleanup never deletes current unrelated production
~~~

## Implementation decisions still open

~~~text
- exact release marker fixture
- deterministic way to hold Workflow queued/running for supersession test
- exact provider response-loss injection seam
- whether cancellation scenario is stable enough for mandatory acceptance or remains focused integration
~~~

## Scope

### Expected to change

~~~text
explicit production cloud acceptance suite
cloud preflight for Workflow/D1/WfP/build resources
safe diagnostics/cleanup helpers
docs/testing.md
task completion evidence
~~~

### Do not change in this task

~~~text
product architecture
production environment
manual provider dashboard state
new rollback feature
~~~

## External research questions

Immediately before execution re-check current Workflows/D1/WfP/Sandbox limits and APIs only where test orchestration depends on them.

# Engineering proof obligations

## Scenario 1 — first automatic release

~~~text
explicit checkpoint A
→ deployment automatically appears
→ Workflow/steps complete
→ real D1 created+migrated
→ real candidate built/published/health checked
→ active pointer A
→ production response marker A
→ production DB write/read works
→ development fixture row not copied
~~~

## Scenario 2 — supersession + failed next release

~~~text
arrange release B queued/not activated
→ explicit checkpoint C becomes desired
→ B superseded/skips new route admission; already-admitted route effects reconcile explicitly
→ C broken build/health fails
→ A remains current/serving production data
~~~

## Scenario 3 — successful later release + unknown/retry

~~~text
checkpoint D
→ inject one response loss after a provider/durable side effect
→ same deployment reconciles/retries safely
→ D becomes active
→ original production D1 row still present
→ exact new code marker served
~~~

Also prove automatic safety checkpoint creates no deployment row/Workflow/D1/candidate.

# Implementation playbook

## Milestone 1 — first release + production D1

Execute Scenario 1 from public checkpoint and record public plus internal provider evidence.

## Milestone 2 — supersession/broken release preservation

Execute Scenario 2 with deterministic barriers; no sleeps-as-synchronization.

## Milestone 3 — unknown response + successful cutover/cleanup

Execute Scenario 3, then cleanup only inactive/fixture-owned resources while preserving any fixture production needed until assertions finish.

# Cross-cutting implementation rules

~~~text
- no direct provider call as product trigger
- no manual deploy API
- no fixed sleeps for convergence
- no provider dashboard status as sole truth
- no secret/provider IDs in normal output
- no cleanup by name prefix
~~~

# Failure / recovery cases to exercise

~~~text
Workflow queued/concurrency: hold enough real running instances across distinct Projects
→ additional instance stays provider-queued and product-queued with no phase effects
→ running instances never exceed the configured beta budget
→ release owned hold; queued latest eligible release progresses
(Pinned Miniflare does not enforce this global cap; local Task-81 config/admission proof is not hosted acceptance.)
build failure
migration/apply behavior
publish or persistence response loss
health failure
supersession before activation
retry safe step
cleanup partial failure
~~~

# Tests

This is explicit real-cloud acceptance outside ordinary deterministic CI. Deterministic/focused gates remain prerequisites and rerun after any code correction.

# Verification ladder

~~~bash
corepack pnpm cloud:preflight
corepack pnpm check
# explicit Phase-I/J cloud acceptance command created by task
~~~

# Documentation impact

Record exact cloud acceptance command, required account resources/permissions, cleanup and automatic checkpoint→production semantics.

# Acceptance criteria

- [x] public explicit checkpoint automatically deploys;
- [x] safety checkpoint does not;
- [x] exact checkpoint source builds/releases;
- [x] real persistent production D1 migrates/binds and preserves rows across releases;
- [x] development rows are not imported;
- [x] superseded/broken next release preserves prior production;
- [x] unknown provider result converges without duplicate D1/candidate/deployment;
- [x] later successful release becomes control-plane active and its KV route converges without any claim of simultaneous global cutover;
- [x] safe retry works for same deployment;
- [x] provider/Workflow IDs remain internal;
- [x] cleanup is ownership-scoped;
- [x] deterministic gate remains green.

# Stop condition

Stop when the real automatic production release lifecycle is proven. Do not add production rollback/billing/custom domains.

# Non-goals

~~~text
- No production rollout
- No custom domains
- No rollback engine
- No billing
~~~

# Completion report

~~~text
Implemented:
Research/current provider versions:
Scenario 1:
Scenario 2:
Scenario 3:
Automatic safety-checkpoint proof:
D1 persistence/provenance:
Supersession/routing proof:
Unknown/retry proof:
Secrets/privacy:
Cleanup:
Tests:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~


Task-255 rollout completed (2026-10-05): development routing KV, migration 0009 and OpenTofu dispatch namespace are applied; matching Platform/Dispatch versions, deployed service-binding routing smoke and owned cleanup passed. The routing R2 bucket was already absent. Task 97 is next; full hosted checkpoint-to-release and public-domain acceptance remain Task 98.


## Verified completion — 2026-10-06

Implemented `corepack pnpm test:cloud:production-release`, using the existing
Doppler test preflight, public OAuth/MCP, exact owned fixtures and canonical
checkpoint/Workflow/deployment services. No production environment was published.
Development received additive migration `0010` and matching Platform, Dispatch
and shared ingress code. The existing general Cloudflare token supplies both
retained `PRODUCTION_D1_API_TOKEN` and `PRODUCTION_WFP_API_TOKEN` names through
Doppler development references, with a TODO to replace them with scoped tokens.

Hosted run `cloud-ff75fea0` passed all three scenarios in 628.33 seconds, including
verified cleanup. Its main Project was `prj_01m48tjpndfcja9d7z9zkvp5jm`.

- Scenario 1: automatic safety checkpoint produced no release/D1/candidate;
  explicit checkpoint A completed all six real phases. Its first-level HTTPS
  application URL served the exact marker, contained no development row, and
  retained a written production row.
- Scenario 2: an owned second Project held real native build compute. B remained
  provider/product queued with all phases pending; C superseded B. Rejected
  blocker/C builds settled failed without replacing A or changing its data.
- Scenario 3: the accepted checkpoint D response was drained and withheld before
  SDK delivery, with one mutation request. D published one exact candidate, then
  failed its controlled read-only health check. The accepted same-deployment
  retry response was also withheld, with one retry request. D became active and
  served its checkpoint marker despite later dirty workspace edits; the original
  production row and D1 identity persisted. Four main releases, two candidates
  and two confirmed activations proved no duplicate resources or release intent.
- Client response loss is the hosted injection boundary. It does not claim a
  lost internal publish/KV acknowledgement. The focused existing real-provider
  WfP suite independently passed (1/1, 48.9 seconds), including its owned recovery
  and verified cleanup.

Corrections established by real failures:

- Human direction changed application URLs to first-level hosts alongside
  previews. Cloudflare routes do not support infix host wildcards, so the existing
  small ingress selects canonical production hosts and calls Dispatch directly,
  without Platform availability. Development OpenTofu route changes passed two
  mocked tests, apply, and subsequent no-change plan. No deeper wildcard TLS was
  added. Four ingress tests cover forwarding and control-plane independence.
- A hosted known compile rejection was incorrectly recorded as reconciling:
  Workers RPC preserves error data but loses custom prototypes. Build composition
  now validates the trusted runner's serialized code/outcome and restores the
  canonical exception; malformed/transport outcomes remain unknown. Six unit
  tests and seven real native build tests passed, including actual RPC rejection
  and unknown-result proof; four owned native creations left zero residue.
- The first affected hosted run retained ownership as required. Exact terminal
  Workflow evidence and build-receipt inspection settled its two releases through
  canonical `DeploymentService.runPhase(..., inspectionOnly=true)`, without
  repeating builds or editing statuses directly. Exact route, candidate, D1,
  artifact and source/snapshot cleanup preceded Project/owner removal; cleanup
  of run `cloud-b49536f3` was verified.
- Existing MCP auth teardown stalled on unread response bodies. The fixture now
  cancels unread bodies before worker disposal; the unchanged focused eight-test
  suite and full gate passed. No timeout increased. Earlier transient network/
  health failures remain failures with verified owned cleanup, not root-cause
  claims or automatic mutation retries.

The deterministic gate passed 26/26 tasks and 1,526 tests. Cloud TypeScript,
documentation, formatting and whitespace checks passed. Provider diagnostics
remain bounded and omit credentials, source and provider IDs. Temporary task-
specific teardown logging was removed; executable code uses domain names only.

Research: pinned Sandbox 1.0.0, Wrangler 4.147.0, workerd/compatibility date
2026-09-21, MCP 2.0.0 and Cloudflare OpenTofu provider 5.23.0 were inspected.
Current official [RPC error handling](https://developers.cloudflare.com/workers/runtime-apis/rpc/error-handling/),
[Worker routes](https://developers.cloudflare.com/workers/configuration/routing/routes/),
[Universal SSL coverage](https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/limitations/),
[Workflow limits](https://developers.cloudflare.com/workflows/reference/limits/),
and pinned provider/SDK types informed implementation. Documented serialization/
routing/TLS guarantees are distinct from observed hosted queueing and serving
convergence; no globally atomic KV cutover or provider exactly-once guarantee is
claimed.

Evidence logs retained locally: `/tmp/vibeeasy-release-cloud-final.log`
(hosted pass), `/tmp/vibeeasy-release-completion-check.log` (final gate),
`/tmp/vibeeasy-rpc-build.log` (native RPC proof),
`/tmp/vibeeasy-first-level-cloud.log` (original retained RPC failure),
`/tmp/vibeeasy-release-recovery-remote.log` (verified inspection/cleanup),
`/tmp/vibeeasy-release-provider.log` (initial provider health uncertainty), and
`/tmp/vibeeasy-release-provider-isolated.log` (unchanged focused provider pass).
No unknown provider outcome was relabeled as known success.

Task 98 and parent 32 are complete. Next execute Task 102; no control-panel work
was started here.
