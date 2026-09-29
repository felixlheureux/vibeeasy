# Task 141 — Reliable cold Project workspace ensure

**Priority:** P0

**Status:** Completed for now at human direction on 2026-09-29. Local failure/retry coverage and a three-reset real-cloud cold recovery run passed. An intermittent re-ensure `internal.unexpected` was reproduced before the final timeout classification change; its exact provider cause was not confirmed. Reopen if this failure recurs. The separate checkpoint Git fetch timeout observed during acceptance belongs to checkpoint recovery, not this ensure task.

## Task-size gate

One outcome: a newly created Project can complete `workspace.ensure` through the existing Git-backed Sandbox path, or return a diagnosable, correctly classified failure. Keep the change within the IDE service, Sandbox runtime/workspace boundary, and focused tests. This task does not own preview HMR.

## Goal

Make cold `workspace.ensure` reliable for a newly created Project on the deployed development platform.

## Why now / dependency

Task 140's real-cloud preview acceptance repeatedly stops at `workspace.ensure` before any preview request. On 2026-09-29, the cloud test failed with public `internal.unexpected` / `inspect_first` (error ID `99e75785-23b3-4351-b607-6477e1054b89`); the diagnostic hook itself timed out and reported `Cloudflare Instance:none`. Other runs did complete ensure, so this is an intermittent cold-start/recovery failure, not evidence that the new preview route is wrong. Task 140 remains open and must rerun its own HMR acceptance after this task.

## Required context

Read `docs/README.md`, `docs/project-vocabulary.md`, `docs/code-architecture.md`, `docs/testing.md`, `docs/configuration.md`, and `docs/external-dependency-research.md`. Follow `AGENTS.md`. Inspect the pinned `@cloudflare/sandbox` package, Cloudflare's current official Sandbox lifecycle documentation, and relevant SDK source/types before changing provider behavior.

## Current implementation / starting map

- `apps/platform/src/ide/mcp.ts` — public `workspace.ensure` adapter.
- `apps/platform/src/ide/service.ts` — authorized Project operation and coordination.
- `apps/platform/src/sandbox/ide-runtime.ts` — runtime ensure entry point.
- `apps/platform/src/sandbox/workspace.ts` — physical generation detection, Git hydration, dependency install, readiness.
- `apps/platform/src/sandbox/runtime.ts` and `coordinator.ts` — Sandbox identity, lifecycle, and lease/fencing.
- `apps/platform/src/sandbox/errors.ts` — provider failure classification.
- `tests/cloud/preview-hmr.cloud.test.ts` and `tests/cloud/fixtures.ts` — failing real-cloud path and diagnostics.

Reuse the existing `HeadlessIdeService` → `WorkspaceRuntime` → Sandbox adapter and Project coordination pattern. First locate the failing operation by correlating the error ID with safe platform telemetry and inspecting real provider state. Do not infer the cause solely from `Cloudflare Instance:none` or the diagnostic timeout.

## Locked decisions / invariants

- GitHub `vibeeasy/dev` is durable source truth; cold Sandbox compute is disposable.
- Keep `/workspace/project` and `PROJECT_DIR` as the source root.
- Authorization and Project coordination happen before provider access; no overlapping mutation after a lease timeout.
- An unknown provider outcome requires inspection before retry. Do not blindly create another Sandbox or rerun Git/dependency commands.
- Provider errors, source, stdout, credentials, and internal IDs stay out of public results and telemetry.
- Do not change preview routing, HMR semantics, or production deployment in this task.

## External research questions

1. What does the pinned Sandbox SDK guarantee about `getSandbox`, `ensure`, cold container creation, timeout, and repeat calls after an unknown outcome?
2. Which provider state can be inspected safely when ensure times out before a running instance appears?
3. Are current duration/keepalive/deadline settings compatible with documented cold-start behavior, and which canonical config owner holds any needed tuning?

Record each answer as documented guarantee, pinned implementation behavior, observed provider behavior, or assumption before coding.


## Reviewed recommendations — 2026-09-29

### Cloudflare model to implement against

This repository is already correctly pinned to the same Sandbox 1.0-preview release for both the Worker package and the container image: @cloudflare/sandbox 0.13.0-next.751.1 and docker.io/cloudflare/sandbox:0.13.0-next.751.1. Keep that exact pairing while fixing this blocker; do not upgrade, downgrade, or switch API generations as the first fix.

For @cloudflare/sandbox@next, use the 1.0-preview lifecycle/error documentation as authoritative where it differs from stable docs. The relevant provider contract is:

- getSandbox() resolves logical Sandbox identity and returns immediately; it does not itself start the physical container.
- The first operation that needs compute can throw ContainerUnavailableError while the container is starting or being replaced.
- ContainerUnavailableError means that operation did not run in the container. It is safe to back off, honor context.retryAfterMs when provided, and retry the complete convergent unit.
- OperationInterruptedError and RPCTransportError are different: the call may already have changed state, so do not blindly repeat side-effectful work. Inspect/reconcile first.
- The same Sandbox ID may later point at a different physical container. Files, processes, and process handles are generation-local.

Re-check before implementation: Cloudflare Sandbox 1.0-preview lifecycle, errors/recovery, error API, sandbox options, and deployment troubleshooting.

### Current-code diagnosis

The current implementation already has the right basic retry boundary in apps/platform/src/sandbox/errors.ts: retryPreparation() retries only the classified not_started case and honors retryAfterMs. Preserve that narrow behavior instead of introducing generic retry middleware.

The merge-blocking gaps are:

1. A final ContainerUnavailableError currently escapes CloudflareWorkspaceRuntime.ensure() as an unknown provider exception and is normalized publicly as internal.unexpected / inspect_first. That is the wrong product classification for work Cloudflare says never started. Exhausted bounded cold-start admission should become workspace.unavailable / retry_with_backoff.
2. retryPreparation() is not aware of the one enclosing OperationDeadline. It can sleep and begin another attempt when too little total budget remains. Retry admission must account for retryAfterMs plus minimum useful headroom and must never reset the operation deadline.
3. getSandboxInstance() configures sleepAfter but leaves Cloudflare containerTimeouts implicit. The provider documents a default instance acquisition timeout. If the reproduced failures are container_starting near that boundary, give the provider startup timeout canonical RuntimeConfig ownership and pass it through getSandbox(); do not inflate unrelated pnpm, Git, dev-server, or total-operation timeouts.
4. ensure() does not reconcile outcome_unknown errors. OperationInterruptedError/RPCTransportError must not immediately cause another full ensure. Perform the narrowest observational inspection available first. If the workspace is already ready, converge to that ready state; otherwise return a canonical inspect-first/outcome-unknown failure.
5. Current provider diagnostics are too coarse. Record bounded phase and attempt metadata at the Cloudflare adapter boundary so a future failure distinguishes container admission, Git policy, Git hydration, dependency install, and dev-server readiness.

Cloudflare Instance:none is not a root cause by itself. Under the current lifecycle model a logical Sandbox can exist while no physical container is running.

### Recommended code shape

Keep the existing path: HeadlessIdeService -> ProjectCoordinator lease -> CloudflareWorkspaceRuntime.ensure -> WorkspaceManager.ensure. Do not add a cold-start service or alternate workspace path.

Evolve the narrow retry helper so it accepts the existing OperationDeadline (or an equivalent remaining-budget callback). For ContainerUnavailableError only: read retryAfterMs, verify that wait + minimum headroom fits in the remaining budget, wait, and retry the full WorkspaceManager.ensure unit. If the budget is insufficient or bounded attempts are exhausted, stop and map to workspace.unavailable. Do not reset the deadline between attempts.

At the Cloudflare adapter boundary classify final outcomes explicitly:

- not_started exhausted -> VibeEasyError workspace.unavailable, 503/backoff.
- outcome_unknown -> inspect current logical workspace state before any repeat. If already ready, return the inspected ready state. If not ready, return an explicit inspect-first/outcome-unknown error; do not convert it to internal.unexpected.
- stale_runtime -> re-resolve current-generation state/handles before restarting work.
- other -> preserve existing error normalization/reporting.

If execution.outcome_unknown remains too command-specific for workspace preparation, add one narrowly named workspace outcome-unknown error rather than broadening or misusing the command error.

### Container timeout recommendation

Cloudflare exposes containerTimeouts on getSandbox(), including instanceGetTimeoutMS and portReadyTimeoutMS. Do not change them speculatively. First correlate the real error reason and elapsed time. If repeated failures are container_starting at approximately the provider default instance acquisition boundary, add canonical RuntimeConfig sandbox timing ownership and project only those values into getSandbox(). A larger instance timeout such as 60 seconds is reasonable only when the measured provider evidence supports it. Keep the overall operation deadline finite.

Do not increase defaultOperationTimeoutMs merely to make the cloud test green, and do not reuse pnpmInstallTimeoutMs or devServerReadyTimeoutMs as container provisioning settings.

### Convergence and partial-work safety

Cloudflare recommends retrying the full unit only when ContainerUnavailableError proves the work was not admitted. Preserve that distinction.

If diagnostics instead show an interrupted Git clone or dependency install, inspect that phase before retrying. In particular, do not assume '.git exists' means hydration is complete after an interrupted clone. Only discard partial local state when it is proven to be an unprepared cold generation whose durable truth is GitHub; never delete a prepared tree that could contain user edits.

Do not reintroduce filesystem snapshots, R2 restore, or a second persistence model.

### Diagnostics to add

For each cold ensure attempt retain bounded internal evidence for: logical operation ID, attempt number, phase, warm/cold generation classification, Cloudflare error class/code, ContainerUnavailable reason, retryable flag, retryAfterMs when present, phase duration, remaining operation budget, and final classification.

Never emit repository contents, stdout/stderr payloads, access tokens, GitHub credentials, provider instance IDs, or arbitrary provider response bodies.

### Focused regression tests

Add deterministic tests that prove:

- ContainerUnavailableError with retryAfterMs waits exactly the provider hint and retries while the deadline permits.
- ContainerUnavailableError with insufficient remaining budget performs no extra attempt and becomes workspace.unavailable.
- Bounded retry exhaustion never becomes internal.unexpected.
- OperationInterruptedError and RPCTransportError are not blindly retried.
- outcome_unknown plus observational state already ready converges to ready without repeating hydration/install.
- outcome_unknown plus not-ready state returns explicit inspect-first/outcome-unknown semantics.
- concurrent ensures remain serialized through the existing ProjectCoordinator lease.

### Real-cloud closeout

Because the reported failure is intermittent, one successful request is not sufficient evidence. After the focused fix: deploy the exact matched Sandbox package/image; create a fresh Project; run cold workspace.ensure; destroy only physical Sandbox compute; ensure again from Git durable state; repeat the fresh/cold path at least three times; capture bounded phase/error evidence for any failure; clean up only resources created by the test.

This is a correctness/reliability proof, not a cold-start benchmark. Do not add p50/p95 release gates here.

## Engineering proof obligations

- A cold Project reaches the existing Git hydration and ready application path through MCP.
- Concurrent or repeated ensure calls preserve one coherent Project workspace generation.
- A timeout/lost response does not trigger overlapping or blindly repeated side effects; retry inspects or fences the prior attempt.
- Terminal, transient, and outcome-unknown failures have the correct canonical error/retry class and enough safe correlation for diagnosis.
- Cleanup owns only resources created by the test or operation.

## Implementation playbook

### Milestone 1 — Diagnose the cold failure

Correlate the reported error ID and capture bounded, redacted phase/provider diagnostics at the owning runtime boundary. Reproduce via the smallest real-cloud `workspace.ensure` path, without weakening Task 140's preview test. Determine whether the failure is Sandbox creation, hydration, install, readiness, deadline, or coordination.

### Milestone 2 — Fix the authoritative path

Change only the owning service/runtime/provider seam and its canonical config owner if a real operational value must change. Preserve fencing and inspect-first behavior. Add focused deterministic failure and concurrency tests for the discovered cause.

### Milestone 3 — Prove cold recovery

Run real-cloud ensure acceptance against freshly created Projects. Once cold ensure is proven, hand the preview HMR failure to Task 142; do not expand this task into HMR work.

## Failure / recovery cases

- Provider reports failure before a Sandbox exists: classify and expose a safe actionable error.
- Provider outcome is unknown after timeout: inspect/reconcile or fence before another mutation.
- Git hydration/install fails after Sandbox creation: retain enough safe state to diagnose and recover on the next ensure.
- Two requests target the same Project: preserve existing Project-scoped serialization.

## Tests and verification ladder

1. Focused runtime/workspace/error tests for the diagnosed failure and retry path.
2. Relevant IDE service and coordinator tests, then `corepack pnpm check:architecture`.
3. `corepack pnpm check`.
4. Explicit real-cloud cold ensure on a new Project with diagnostic capture and owned-resource cleanup.
5. Task 142 owns the subsequent `corepack pnpm test:cloud tests/cloud/preview-hmr.cloud.test.ts` HMR proof.

A skipped cloud run is not a pass. Do not use arbitrary sleeps or fake Sandbox responses as proof of provider lifecycle behavior.

## Documentation impact

Update active runtime/operations docs only if the verified lifecycle or retry contract changes. Keep Task 140's status open until its own HTTPS/preview/HMR acceptance passes.

## Acceptance criteria

- [ ] The specific cold ensure failure is diagnosed at its authoritative boundary with safe evidence.
- [ ] Fresh Project ensure succeeds reliably in real cloud, with a correctly classified inspect-first recovery path for unknown outcomes.
- [ ] Focused race/failure tests and `corepack pnpm check` pass.
- [ ] Real-cloud cold ensure evidence passes; Task 142 remains the separate HMR owner.
- [ ] No parallel service path, public provider leak, or unrelated preview change is introduced.

## Stop condition

Stop once cold ensure and its failure/recovery model are proven. Do not treat a passing ensure as completion of Task 140.

## Non-goals

- Preview HMR transport or Vite source propagation.
- New snapshot/cold-start optimization.
- Production deployment or Project source model changes.

## Completion report

Report: implemented change; authoritative path and race/unknown-outcome evidence; official Sandbox research; focused and full checks; real-cloud cold ensure result; Task 142 readiness; docs impact and deviations.
