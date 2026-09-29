# Task 141 — Reliable cold Project workspace ensure

**Priority:** P0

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
