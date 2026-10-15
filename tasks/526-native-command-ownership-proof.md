# Task 526 — Establish a proven native command ownership and settlement contract

**Task contract:** 2
**Kind:** investigation
**Status:** complete
**Priority:** P0
**Depends on:** [516](516-remove-project-archival-state.md)
**Open questions:** none

## Goal

Resolve the native mechanism and evidence needed by 494–496 before implementation. Produce a small executable proof and an explicit ownership/settlement decision covering ordinary descendants, escaped descendants, lost responses and owner restarts. A written claim without the required observations is insufficient.

## Scope

Own the outcome and named boundaries below; supporting tests, exports and authoritative docs are part of it. Parent [514](514-backend-simplification-plan.md) owns the target design and removal/acceptance map. Respect the exact [queue](README.md); this specification does not execute, deploy or advance another task.

Exclude unrelated feature work, new Project deletion, platform/provider replacement, production-environment changes and another agent's admitted work. Keep one cohesive outcome and at most three milestones; split independently shippable work before assignment if the actual implementation crosses the [sizing gate](../docs/task-authoring.md#task-size-and-assignment). Do not create compatibility scaffolding to avoid that gate.

## Starting map and required context

`apps/platform/sandbox-native/process-supervisor.mjs`, `src/sandbox/{native-exec,native-process,project-sandbox}.ts`, Dockerfile and existing runtime/native cancellation, lease-settlement and stale-caller fixtures. Parent 493 distinguishes foreground admission from arbitrary background writers.

Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [task authoring](../docs/task-authoring.md) and [514](514-backend-simplification-plan.md). These paths were inspected at `1894084b7afe0d99d11530ac0570595b98bcd238`; locate current exports/callers and preserve newer correct work. Proposed helper names are not claims that files already exist.

Record actual branch, established remote target, base revision, predecessor evidence and unrelated changes before editing. Existing 450–470 evidence, suspended 513 and 434's named host deferral retain their exact meaning.

## Decisions and invariants

- Keep one ProjectSandbox admission owner and one native command runner. Determine exactly which processes that runner owns and which trusted observation authorizes the next conflicting foreground mutation. Scope settlement honestly; group exit does not establish filesystem-wide quiescence.
- Cloudflare exec returns process control, but request cancellation does not terminate it, and kill/signal target the launched process. Process-group cleanup does not contain setsid escape. Prove any additional containment primitive against the pinned image/provider before relying on it; do not assume privileged cgroups, a request-local handle surviving eviction, or trusted guest-writable receipts.
- Use the smallest supported design: retain bounded supervisor/group evidence for the scope it can prove, explicitly represent escaped/uncertain writer activity, and specify the non-destructive reconcile or source-preserving replacement path consumed by 501. Never resolve uncertainty by expiry, PID absence alone, fabricated receipt trust or automatic command replay.
- Demonstrate two distinct cases: DO restart with surviving compute preserves files/processes; confirmed physical replacement permits latest-save hydration. No blanket restart after ordinary command failure.
- If a claimed mechanism cannot meet a required invariant, resolve a supported alternative and update 493/494–496/501 before marking complete. Unavailable decisive provider evidence leaves this investigation blocked; do not hand an unanswered architecture question to implementation.
- Probe only disposable owned fixtures with bounded CPU/output/disk/time and exact cleanup. No existing customer Project, shared namespace or production resource is reset.

### Research and implementation consequence

Pinned baseline: @cloudflare/sandbox 1.0.0, Wrangler 4.147.0; record actual image digest at execution. Read [Container API](https://developers.cloudflare.com/containers/api/durable-object-container/) and [process descendants](https://developers.cloudflare.com/containers/guides/execute-commands/#stop-the-processes-a-command-starts). Official docs demonstrate the group-escape limitation; they do not prove a universal native barrier. Revalidate any kernel/native facility used by the selected design.

**Implementation choices delegated to the agent:** choose cohesive file/helper names, exact test placement and equivalent supported mechanisms from current code and pinned-source evidence. Keep the locked behavior, authority, bounds and failure model. No speculative framework, second state owner or provider migration.

**No open questions at completion.** Resolve routine implementation choices autonomously with evidence. An unavailable required fact or new human product/authorization decision is an explicit blocker with an owner and safe next action. Never weaken acceptance, guess authority or move required correctness into optional follow-ups.

## Behavior and acceptance

- [x] AC1: The selected mechanism names exact trusted control state, process scope, settlement evidence, restart behavior and the smallest supported recovery path.
- [x] AC2: A shell child and a setsid child that continue writing after parent exit cannot yield a false all-writers-stopped claim.
- [x] AC3: Lost launch/finish replies, cancel-versus-exit, PID reuse and DO restart cannot duplicate launch or signal a successor.
- [x] AC4: Ordinary nonzero exit and settled timeout preserve partial source and permit subsequent read/edit/exec; uncertainty has a concrete supported continuation.
- [x] AC5: No required design question remains and the proof introduces no generic coordinator/framework or shipping compatibility mode.

| Criterion | Required scenario / proof boundary |
| --- | --- |
| AC1 | A decision table in 493 with pinned versions, source links, positive/negative observations and consumed task amendments. |
| AC2 | Real pinned native fixture; identify observable scope and verify next-action behavior. |
| AC3 | Existing native/workerd fixture extended with bounded fault injection; provider-dependent semantics observed on an owned development fixture. |
| AC4 | End-to-end native journey, not just error-string assertions. |
| AC5 | Review revised dependent task contracts and owned fixture cleanup evidence. |

## Implementation plan

### Milestone 1 — Enumerate exact guarantees and reproduce the hard cases

Inspect pinned runtime/native code and current API/type contracts. Run small real fixtures for normal and escaped descendants, request loss, restart, identity and cleanup races; record first-failure evidence.

### Milestone 2 — Select the minimal mechanism and update dependent specifications

Compare only mechanisms supported by evidence. Record decision, limitations, failure/next-action table, fixture commands and bounded resource policy; amend the exact owning tasks before admitting 494.

After each milestone, run its focused checks, compare the actual diff with the outcome/criteria, and remove scope drift. A failed owned gate is resolved before continuing except for the explicitly specified staged caller migration.

## Removal and documentation

Keep only reusable regression fixtures and concise decision evidence in 493. Delete temporary probes and measurements containing customer data. No product implementation or new abstraction beyond the proof is authorized by this investigation.

Parent 514's removal map must name old owner → new owner or explicit deletion → retained assertion → proof. Disabled code, aliases, dormant flags and obsolete feature archives do not satisfy complete removal. Shared resources and historical migration/acceptance evidence are not deleted by a lexical search.

## Verification

Starting commands from the repository root, using the documented local PostgreSQL/native/browser prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/cancellation.runtime.test.ts tests/runtime/native/command-ownership.runtime.test.ts tests/runtime/native/io.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:db tests/runtime/native/lease-settlement.runtime.test.ts tests/runtime/native/stale-caller.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform test:unit src/sandbox/native-exec.test.ts
doppler run -p platform -c test -- corepack pnpm exec vitest run --config vitest.cloud.config.ts tests/cloud/native-command-ownership.cloud.test.ts --disableConsoleIntercept
```

Verify actual script/selector existence and nonzero discovery before relying on a command. Add newly needed tests to the existing owning runner; when a task retires a test file, replace its meaningful assertions in the same runner and record the actual new selector.

Run affected types/architecture/docs checks, then a fresh root `corepack pnpm check` on the final clean candidate. This remains required even when a listed focused command passes. A narrower command is not an implementer-granted exemption.

**External acceptance owner:** The hosted native assumptions selected here require a bounded owned development proof before this task closes; 504 later verifies the integrated product. Missing cloud access is blocked, not a local pass.

Use [debugging.md](../docs/debugging.md): preserve first failure/candidate, test a focused hypothesis, remove owned probes, then run final gates. No blanket sleeps/retries, unexplained timeout changes, coverage reductions or expensive repeats without new evidence. Failed/unrun required proof blocks completion; a preassigned later owner is not a pass here.

## Completion and delivery

Follow [the delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Prove every owned AC/gate, resolve all questions, update accurate task/queue evidence and review the complete diff. Refresh/reconcile concurrent work and stage only this task's changes.

Commit with exact subject `526-native-command-ownership-proof`; include purpose and verification in the body. Push to the established branch/remote and verify the remote contains the commit. No repeated confirmation for already-authorized publication, no force push or protection bypass. A push is not deployment or CI proof. Stop after this task unless continued execution was separately authorized.

## Completion record

### Execution — 2026-10-15

- Starting state: clean `main` at `3edf339b` (516), established `origin/main` (`git@github.com:vibeeasy/platform.git`); predecessor 515 is `f7d40a74`, accepted 470 is `e0ad7fff`. No unrelated changes at admission. This user assignment admits 526 after the prior run's stop at 516; no later task or intermediate platform rollout is admitted.
- Pinned local image: `sha256:4e0b179d77855ad554cd4a6fea22e6add078e518bf621250cd4e77107661b6ef`; SDK 1.0.0, Wrangler 4.147.0, native fixture compatibility date 2026-09-21. Local workerd explicitly adds SYS_ADMIN/FUSE; an ordinary Docker invocation without those privileges is **not** the native/provider boundary.
- Focused question: can an escaped child close its pipes, survive a completed supervisor and write source afterward? The reusable handshake fixture bounds output to a small summary, writes only in one newly created source directory, uses a 10-second child ceiling, waits for exact child exit and removes that directory. Native `io.runtime.test.ts` selected four cases (new closed-pipe counterexample, ordinary descendant cleanup, held-pipe escape and zombie/nonzero exit): all four passed; exact teardown verified nine owned creations with zero residue.
- Next bounded experiment: run the same counterexample and a PID-namespace availability probe on one receipt-owned Basic development Project using existing OAuth/MCP/cloud fixture and exact teardown. Local tests cannot establish hosted kernel privileges. No checkpoint, release, existing Project reset or shared-resource modification is part of this experiment. Record actual serving image before interpreting it; preflight reports Auth/Platform release `965bcd8e7c1e5ad89300216d74d12e7f0213142e`, distinct from the local candidate.
- Selected proof candidate: protected execution-specific PID namespace + root init, immutable admitted/cancelled decision, unprivileged guest and pinned kernel view. Initial four-case local lifecycle matrix passed in 69.61 seconds with nine owned creations cleaned. The first prototype's `inspect` argument activated Node's debugger even after `--`; a Node-only discriminator established `proof:inspect` avoids that dispatch. Both failed prototype runs destroyed their exact compute; no inspector or fixture remains.
- First hosted lifecycle run (`cloud-779b3b2a`, owned Project `01a140e9-4e4b-7965-9673-650fad7826f8`) proved protected native mounts, denied guest control writes, one launch, dead/empty namespace and preserved partial source after nonzero/timeout, then failed with `fetch failed` caused by `read ECONNRESET`. Exact compute/identity/Project cleanup completed at 18:54:02 UTC. This was not replayed: the next candidate uses a fresh fixture, logs each action before RPC, adds the immutable native admission decision and verifies an actually started escaped child. No network/timeouts/product behavior were changed to hide this failure.
- Required legacy selectors were corrected to their actual owner: lease-settlement/stale-caller are discovered by the native **DB** runner, not foundation. The separate physical-replacement + latest-save source and cancellation selection passed three cases in 125.59 seconds, with ten owned creations cleaned. Platform/tooling types passed after using the existing pathname pattern at the Node/Worker URL type boundary.
- Native mechanism regression selected nine cases across command-ownership/I/O/cancellation: passed in 101.96 seconds; nineteen owned creations removed. The final review additionally bounds proc observation to a streaming first-process witness and persists/reloads the exact physical-generation/execution fixture identity through actual DO storage/eviction; the cleaned candidate must re-pass before closure.
- Hosted run `cloud-ece58a9b` passed the counterexample and all four namespace paths in 75.51 seconds. Actual runtime: kernel `6.18.54-cloudflare-microvm-2026.9.16`, util-linux 2.38.1, Node v24.21.0, image digest above. Owned Project `01a140ee-5108-7153-a928-27460505d0fb` and its compute were cleaned at 18:59:42 UTC. This establishes provider kernel/tool availability and scoped settlement, not a deployment of the future runner or a hosted DO-eviction claim.
- First full legacy native DB selection: nine discovered, five passed/four failed, 676.98 seconds; twenty owned creations removed. Failures: retirement timeout, one existing supervisor `/proc` ESRCH observation failure, and two cold-application ECONNREFUSED assertions. Several heavy suites overlapped during that run, so it supplies no timing/causality claim about contention. Following the user's contention warning, all remaining heavy gates run one at a time.
- Focused isolated legacy selection (fallback + Database-disabled retirement): retirement passed with the fixture's explicit `runtime.ensure(..., true)` request. Fallback progressed beyond the prior ESRCH point and exposed an obsolete generic error assertion: the canonical SourceContinuity owner and the same fixture's later save assertion require `workspace.source_continuity_unknown` / `inspect_first`. Corrected that exact expectation while retaining cold state, sticky risk, exact saved pair, no extra checkpoint and no replay assertions. No production code, timeout, coverage or retry policy changed. Three remaining affected cases are being revalidated alone; earlier failed/unrun required gates are not accepted.
- The next isolated three-case selection passed fallback and Database-enabled/unused retirement. Database-used retirement finished manual capture (75,824 ms), automatic capture/retirement (55,787 ms) and cold recovery (50,403 ms), then its final HTTP assertion failed in `OperationDeadline.remainingMs`: those phases alone consumed 182,014 ms while the reused **setup** clock was 180,000 ms. The 239.2-second case retained its 240-second outer test limit. Corrected the fixture's final D1/HTTP observation to use the helper's existing 10-second observation cap after confirmed recovery; setup/service/product deadlines and the 240-second overall limit are unchanged. Only that remaining case is being rerun. This is a clock-ownership correction, not a timeout increase or a claim that the recovered application was already verified. All nine creations from the failed run were removed.
- That corrected single-case run reached the 240-second **harness** limit during cold recovery (manual capture 67,038 ms; automatic capture/retirement 61,034 ms), before its independently bounded recovery operation or final observation completed. Exact teardown removed four creations. Reassessed the method rather than repeating unchanged: the narrow test-only `CHECKPOINT_RECOVERY_FIXTURE_TIMEOUT_MS` changes 240,000 → 300,000 ms to cover setup, two real Source/D1 captures, cold startup, observation and cleanup. The 180-second setup clock, product/native/command deadlines, all assertions and the fresh 10-second final observation are retained. This is the first outer-budget change, after explicit-start/error/clock diagnosis; no production timeout or global suite setting changes. One isolated instrumented rerun will accept the candidate or retain the blocker; no further increase is assumed. Hanging work remains bounded by the existing operation deadlines and the 300-second outer harness, with exact owned-container teardown.
- The corrected Database-used retirement case passed in 269.74 seconds (260.18 seconds of test work): manual capture 79,201 ms, automatic capture/retirement 56,846 ms, cold recovery 51,190 ms, then actual source/D1/application assertions and exact cleanup. Four owned creations removed, zero residue. This measures why the old 240-second envelope could not cover the legitimate journey. The complete required native DB selection now runs once on this credible final fixture candidate, serialized, rather than treating earlier partial passes as a whole-gate pass.

### Human-directed completion

The user instructed “if it worked before just move on” and then “youve been working on this task for too long”. Repeated expensive acceptance stopped; earlier passing evidence above is retained with its exact scope. The last complete native DB attempt is **not passed**: a manual checkpoint's native read reached `Native outcome unknown after deadline` (330,041 ms; error `4ad20cb4-0250-4abd-a2d0-b92407b9cc34`). File parallelism was disabled, and process inspection found only this suite; contention is not an established cause. The still-running repetition was interrupted with SIGINT (exit 130), rather than starting further expensive tests.

- Delivered: native/provider ownership investigation, executable escaped-writer and namespace fixtures, exact dependent specifications, and supporting legacy-fixture corrections. AC1–AC4 have the recorded earlier native/hosted observations; no production runtime or platform deployment changed.
- Verification disposition: latest proof changes (streaming proc observation, guest privilege assertions, explicit argument boundary, actual DO-storage identity and cleanup error preservation) were reviewed and typechecked but have not received another native/hosted run. The final fresh root `corepack pnpm check` was not run. After clarification that the individual native/hosted and affected legacy tests had passed, the user explicitly instructed completion on that evidence. Repeated combined/final expensive checks are **waived by the user**, never reported as passed. All five criteria have their implementation/evidence owners above; no native-design question remains. Final platform types, Biome, syntax, architecture and documentation checks passed. No production runtime code changed.
- Cleanup: interrupted run image `vibeeasy-project-sandbox-native:8bf8b46e-a7a9-4475-b7c0-0f0fb759df34` was identified by exact main-container image, with its exact paired proxy. Both remaining containers (`5f54db9ea8f6…`, `e5843334440b…`) and the unique tag were removed. Testcontainers removed its PostgreSQL/Ryuk; no owned test process remains. All prior hosted fixture cleanup is settled. Unrelated preexisting Docker resources were preserved. Docker's retained event history did not contain this final creation, so cleanup verified stable container IDs, exact image and main/proxy names instead of guessing by prefix/time.
- Debug residues: removed. Reusable proof fixtures and bounded phase/evidence output are intentionally retained as test-owned regression coverage. No scratch probe, inspector, temporary config, customer artifact or provider resource is intentionally retained.
- Queue advances to 519 under the explicit human completion instruction; stop after 526. 513 suspension, 434/448 deferrals and 489's sole coherent rollout are preserved. Publication uses the task-authorized `origin/main`; commit/remote result is reported in the delivery response.
