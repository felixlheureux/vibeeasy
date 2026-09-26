# Task 127 — Workspace Cold-Start Cloud Acceptance

**Priority:** P0

## Goal

Prove in real Cloudflare that new-Project and existing-Project cold workspace paths restore valid snapshots correctly, materially reduce time-to-ready, and degrade safely to Git hydrate/install when snapshot acceleration is unavailable.

## Why now / dependency

Final child of Task 121. Runs only after Tasks 122–126 are complete. This task validates the provider/runtime behavior and performance claim; it is not a place to redesign the implementation.

## Required context

Read:

```text
- tasks/121-workspace-cold-start-acceleration.md
- Tasks 122–126 completion reports
- docs/testing.md
- docs/external-dependency-research.md
- current cloud test/preflight framework
- workspace timing telemetry/results
```

## Current implementation / starting map

By this task, the implementation should expose truthful timings for:

```text
container ready
snapshot lookup/restore
Git policy/verification
Git fallback hydrate
fallback dependency install
Dev server ready
Total ensure
Fast-path/fallback classification
```

Inspect actual names rather than inventing duplicate metrics.

## Locked decisions / invariants

```text
- acceptance uses real Cloudflare Sandbox/Containers/R2; mocks do not prove this task.
- test must force genuinely cold physical generations rather than measuring a warm process.
- correctness has priority over a numeric latency target.
- record p50/p95 over enough repeated trials to distinguish noise from improvement.
- compare snapshot fast paths against forced fallback baseline in the same environment/template/project class.
- no hard release SLO should be invented without evidence; report measured values and then set/adjust a threshold only if stable enough to enforce.
- snapshot/provider outage must still reach ready through Git fallback when GitHub is healthy.
- tune `sleepAfter` from measured cost/user experience rather than retaining the current 2-minute value by inertia.
```

## External research questions

Re-check current Cloudflare container lifecycle/cold-start behavior, Sandbox sleep semantics, backup restore production behavior, and any plan/resource limits that affect the test. Record documented guarantees separately from observations.

## Scope

Includes real-cloud tests for:

```text
1. New Project from starter template snapshot on cold sandbox.
2. Existing Project from exact-revision workspace snapshot on cold sandbox.
3. Missing/expired snapshot fallback.
4. Corrupt/incompatible/mismatched snapshot fallback where safely injectable.
5. Backup/R2 unavailable or restore failure classification without source loss.
6. Source correctness and dev-server readiness after each path.
7. Latency baseline vs optimized p50/p95.
8. Evidence-based development/production sandbox sleepAfter recommendation and config adjustment if warranted.
```

### Expected to change

```text
- tests/cloud/** or canonical provider acceptance location
- workspace timing assertions/diagnostics if existing output is insufficient
- config sleepAfter only if evidence supports a change
- docs describing measured cold-start architecture/acceptance
```

### Do not change

```text
- template/data model architecture
- checkpoint ordering semantics
- backup provider abstraction
- introduce warm pools
- weaken fallback correctness to hit latency numbers
```

## Engineering proof obligations

```text
New Project
- valid template snapshot reaches ready with correct Project Git identity/source.

Existing Project
- exact-revision snapshot reaches ready with HEAD equal to durable vibeeasy/dev truth.

Fallback
- invalid/unavailable snapshot reaches ready through clone/install and reports fallback truthfully.

Performance
- snapshot paths show material improvement over forced fallback; capture p50/p95 and phase timings.

Lifecycle
- test proves the fast path after actual container replacement/sleep, not merely same-container warm ensure.
```

## Implementation playbook

### Milestone 1 — Deterministic cold-generation fixture

Create/reuse a cloud fixture that can prove physical cold replacement and owns all resources it cleans up.

### Milestone 2 — Correctness + failure acceptance

Run new/existing snapshot and forced fallback scenarios with exact source assertions.

### Milestone 3 — Performance evidence + sleep policy

Collect repeated baseline/optimized timing samples, report p50/p95, and adjust `sandboxSleepAfter` only from evidence. If 10m (or another value) is selected, document the latency/cost rationale.

## Verification ladder

```bash
# deterministic repository gate first
corepack pnpm check

# then exact real-cloud suite
<current canonical cloud test command for this acceptance>
```

Skipped/unconfigured cloud tests are not a pass.

## Acceptance criteria

- [ ] genuinely cold new-Project snapshot restore passes in real Cloudflare;
- [ ] genuinely cold existing-Project exact-revision restore passes;
- [ ] invalid/unavailable snapshot safely falls back to Git/install;
- [ ] source/Git identity remains correct on every path;
- [ ] p50/p95 optimized vs fallback timings are recorded with phase breakdown;
- [ ] measured improvement is material enough to justify the complexity, or the task reports that it is not;
- [ ] sleepAfter is explicitly retained or changed based on measured evidence;
- [ ] deterministic `corepack pnpm check` and required cloud suite pass.

## Non-goals

```text
- No warm container pool.
- No speculative prewarming.
- No multi-region benchmarking framework.
- No arbitrary latency promise unsupported by evidence.
```

## Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```