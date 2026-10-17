# Task 336 — Measured, Bounded Validation Concurrency Policy

**Task contract:** 2
**Kind:** investigation
**Status:** complete
**Priority:** P0
**Depends on:** [335](335-postgres-migration-proof-query-consolidation.md), [324](324-test-performance-baseline-and-proof-inventory.md), [325](325-reuse-immutable-workflow-test-bundles.md), [326](326-single-execution-ax-baseline-results.md), [327](327-static-checker-positive-fixture-isolation.md), [328](328-mcp-instruction-and-discovery-test-consolidation.md), [329](329-workflow-recovery-proof-consolidation.md), [330](330-independently-selectable-project-integration-tests.md), [331](331-focused-test-graph-and-complete-gate.md), [332](332-content-correct-local-validation-cache.md), [333](333-notes-authenticated-fixture-cost-reduction.md), [334](334-bounded-wrangler-d1-fixture-invocations.md)
**Open questions:** none

## Goal

At `e636888`, `turbo.json` sets outer concurrency to one; ordinary Node/jsdom Vitest allows two workers. Some comments/documentation still describe two outer tasks. CI manually selected lanes explicitly override to two, while native is serial. These observations reveal a policy/documentation mismatch, not proof that more parallelism is safe.

Measure after repeated fixture work has been reduced and the graph made explicit. Compare fresh execution to fresh execution; cache hits, smaller selected scopes and removed duplicate scenarios must not be attributed to concurrency.

## Scope

Follow [queue.json](queue.json) and named prerequisites. Apply [323's current-baseline applicability and local execution cadence](323-test-performance-without-coverage-loss-plan.md#current-baseline-applicability--mandatory-for-every-child); this task changes only local validation.

### Stop condition / non-goals

Stop at a justified bounded policy or explicit retention. No host-sized parallelism, `--parallel`, isolation disable, generic resource scheduler, time-budget inflation, automatic retries, hosted CI activation or product runtime change.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Type:** Bounded measurement and policy decision, with only a small justified configuration change.
**Recorded admission:** Queued — do not raise concurrency before prior fixture/graph/cache changes are resolved.
**Priority context:** P0
**Parent:** [323](323-test-performance-without-coverage-loss-plan.md)
**Dependency context:** Tasks 325–335 resolved with their evidence; reuse [324](324-test-performance-baseline-and-proof-inventory.md).
**Continuation:** Return to [queue.json](queue.json) after delivery; child/context pointers do not admit another task or hosted work.

### Required context / exact owners

Read parent 323, Task 324 measurements, Task 332 fresh/local-cache interface, current timeout/flake rules, and historical Tasks 175/200/202–206 for prior contention and accepted limitations.

Inspect/possibly change narrowly:

```text
turbo.json                         # outer task admission
vitest.shared.ts                   # ordinary Node/jsdom pool policy/comment
scripts/repository-tasks.ts         # existing launcher, only if needed
.github/workflows/ci.yml            # manual lane commands, not trigger activation
docs/testing.md
docs/local-development.md
```

Inspect and preserve separate resource owners:

```text
vitest.worker.shared.ts
apps/platform/vitest.integration.config.ts
apps/platform/vitest.worker-cli.config.ts
apps/platform/vitest.sandbox-native*.config.ts
apps/platform/tests/runtime/native-test-config.ts
apps/platform/tests/integration/support/integration-setup.ts
tests/app-live-d1.ts
```

Do not change native/provider/Workerd caps as part of a pure Node scheduling experiment. A global outer cap also admits heavyweight tasks unless the graph explicitly prevents it; measure the actual expanded schedule before changing the default.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One outcome: choose a safe developer scheduling policy from comparable resource/performance evidence. At most three milestones, existing Turbo/Vitest policy owners and documentation only. Do not build a resource scheduler, alter native lifecycle or change several pools simultaneously. A documented decision to retain concurrency one is valid when a higher setting is unsafe or not measurably useful.

### Engineering-quality gate

**A/B — Authority:** Turbo controls outer admission, Vitest controls per-invocation workers, and runtime/native configs control their own resource policies. Reuse these; do not add ad hoc semaphores or multiple competing env limits.

**C — State/races:** total resource use includes nested esbuild, Miniflare/workerd, Wrangler, browsers, PostgreSQL connections and Docker—not only visible Turbo nodes. Preserve per-test isolation, DDL fixture separation, cancellation, owned cleanup and fixed-port exclusivity. Higher concurrency cannot mask race failures with retries or relaxed assertions.

**D — Trust:** measurements contain only safe process/resource counters and redacted failures. No environment dumps, credentials, raw customer data or unrelated process termination. Do not publish machine-specific private paths without redaction.

**E — Tooling facts:** verify installed Turbo cap/argument behavior and Vitest pool/resource semantics using their current pinned help/source. `--parallel` bypassing normal graph/caps is not an acceptable optimization. A local result does not prove GitHub hosted runner behavior; CI remains manual-only and any unmeasured runner class is labelled unverified.

**F — Constants:** a changed outer cap belongs to one existing repository policy owner. Do not add product RuntimeConfig/env fields for test scheduling. Keep timeouts/retry zero and other worker counts fixed while measuring one variable. Record old/new values, scope, evidence and rollback mechanism for any adopted change.

**G — Proof:** equal task/test inventory + force-fresh execution → fair comparison; resource peak/cleanup/failure evidence → safety; actual schedule trace → no unintended native/port overlap; repeated samples → measured benefit or deliberate retention. No product behavior or public contracts change.

### Locked comparison protocol

Use the same commit/diff, installed dependencies, prepared images, hardware/Docker allocation, power/load conditions, and selected case inventory for each comparison. Record deviations. At least three comparable successful targeted samples per candidate, retaining failures and reporting sample count, median and range. Interleave baseline/candidate runs where practical to reduce warmup bias.

Starting comparison:

```text
A: outer 1, existing inner Node worker count unchanged
B: outer 2 for a demonstrably safe pure Node/TypeScript selection,
   same inner count and same selected proof inventory
```

The constrained Codex development VM is the relevant resource budget; record its available CPU/RAM/Docker limits, not a larger workstation as a substitute. Current outer 1 remains the default. This is a test candidate, not a locked new default. Do not jump to host CPU count, change Node pool type/isolation, or increase both outer and inner limits. If changing the global cap would overlap heavyweight jobs unsafely, retain the global cap and document a safe explicit pure-task command instead of introducing a scheduler. A new broad graph policy requires a separate task.

Record elapsed time, CPU/load, peak RSS or available memory pressure signal, Docker CPU/RAM when relevant, concurrent process/container count, SQL connection pressure, failures/timeouts, task start order and cleanup. Do not claim exact peak memory when the chosen tool only samples periodically; label the measurement method.

## Behavior and acceptance

- [x] AC1: baseline/candidate compare the same force-fresh inventory with one scheduling variable changed;
- [x] AC2: actual nested resource use, failures and owned cleanup are measured/reported;
- [x] AC3: the scoped optional cap has repeatable benefit without observed isolation, memory/port or failure-propagation regression;
- [x] AC4: native/effectful caps, retries, timeouts and CI triggers remain unchanged;
- [x] AC5: the unmeasured global/hosted candidate is not adopted;
- [x] AC6: policy/docs agree and the complete fresh gate passes under the final supported policy.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure/recovery cases

Timeout under candidate → classify exact clock/phase, compare isolated schedule and inspect leaks/contention before any policy change. OOM/port collision/DDL lock interference → reject candidate or route narrow fixture defect; do not serialize all tests or hide it with retries. Unavailable resource telemetry → report limitation and avoid unsupported safety claims. Unmeasured hosted runner → keep manual policy unverified, no trigger activation. Failed child/cancel → aggregate nonzero and owned cleanup preserved.

## Implementation plan

### Milestone 1 — Establish comparable post-optimization baseline

Freeze the current proof inventory and force-fresh mechanism after Tasks 325–335. Run one ordinary/full baseline and the selected pure lanes, retaining the same resource limits. Capture actual nested process activity and verify port 5173/native fixtures remain outside the candidate overlap. Record current comments/docs that disagree with actual defaults.

**Gate:** an unexplained failed baseline or resource leak blocks the concurrency comparison; do not increase budgets to obtain a sample.

### Milestone 2 — Measure one bounded candidate

Use existing CLI overrides rather than committing a new default first. Compare outer one versus two for the justified selection. Run selected cases independently and together; retain failures under both schedules. Verify one intentionally failing child causes nonzero aggregate exit and cancellation cleans its own processes/resources under the candidate schedule. Do not introduce production cancellation probes or disturb unrelated local work.

If the candidate changes full-gate overlap, run the actual complete fresh graph under that proposed schedule with preflight-safe fixtures. No positive local result is labelled hosted CI acceptance. Reject a candidate that causes leaks, port collisions, nondeterminism, memory pressure/OOM or materially worse tail behavior—even if its fastest sample improves.

### Milestone 3 — Adopt or deliberately retain policy

Adopt only a configuration whose benefit and safety are supported. Keep the diff narrow: existing cap/explicit command and corresponding comments/docs. If no candidate is safely better, retain outer one and document exact measurements; correct stale prose without claiming a speedup. Preserve native serialization and effectful acceptance exclusions.

Run final supported command(s) and the complete fresh gate with retry zero. Provide an explicit rollback to the previous cap/command, not a timeout increase. Record cache timing gains separately from scheduling gains.

## Removal and documentation

### Documentation impact

Make `turbo.json`, shared-policy comments, testing/developer instructions and manual CI lane explanations agree with implemented truth. Do not rewrite completed historical samples or duplicate policy values in multiple owners. Explicitly label optional measured overrides and which environments were not tested.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder

Use the installed supported interface and exact actual pure selection:

```bash
corepack pnpm check --dry=json
corepack pnpm tasks typecheck --concurrency=1 --force --summarize
corepack pnpm tasks typecheck --concurrency=2 --force --summarize
corepack pnpm exec vitest run --config vitest.root.config.ts tests/test-lanes.test.ts
corepack pnpm check:architecture
corepack pnpm check --force --summarize
```

The `typecheck` example is eligible only after inspecting whether its actual package commands start generators/runtime processes; choose a narrower verified package selection when necessary. Document the exact scope. Do not use a smaller filtered run as evidence for a changed global full-gate cap.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`336-measured-validation-concurrency-policy`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Include all comparable samples, median/range, selected graph, process/resource method, old/new-or-retained cap and explicit unverified runner boundaries.

### Completed local investigation — 2026-10-16

**Starting state and owners.** Clean `main` at `646305f6` with `origin/main` at the same revision; no staged, unstaged, untracked, or task-owned running work. Task 335's fresh 32-task gate and Task 324's historical 222-file/2,345-case baseline were inspected; children 325–335 changed selected fixture work, so that older count is context, not an equal-work timing denominator. The current dry complete graph has 39 nodes, 32 executable tasks; its nested `check:repo` runs the fixed-port Vite/D1 fixture and static checks. The five-task candidate dry graph contains exactly `@vibeeasy/config`, `contracts`, `db`, `dispatch`, and `ui` `typecheck` commands, each `tsc --noEmit`; it has no generator, PostgreSQL, Wrangler, native, Worker or browser command. The complete graph does contain those heavier owners, so a global cap of two is unsupported. `turbo.json` remains `concurrency: "1"`, and ordinary Vitest remains two isolated fork workers with retry zero. Installed Turbo 2.11.7 help and [run reference](https://turborepo.dev/docs/reference/run) confirm `--concurrency`, `--dry=json`, `--force`, `--summarize`, default cancellation and that `--parallel` ignores the cap. [Vitest 4 worker guidance](https://v4.vitest.dev/guide/parallelism) distinguishes its per-invocation file pool from outer scheduling. The pinned commands and actual graph, rather than current web defaults, determine this result.

**Comparable A/B samples (AC1–AC3, AC5).** On the same Ubuntu VM and source/runtime candidate, with installed dependencies and images fixed, the same five tasks ran force-fresh with only outer Turbo concurrency changed. Runs alternated A/B/A/B/A/B. All six exited zero, executed five tasks and had zero cache hits. Wall seconds and sampled command-tree resource peaks:

| Sample | A: outer 1 wall / RSS MiB / processes | B: outer 2 wall / RSS MiB / processes |
| --- | --- | --- |
| 1 | 9.628 / 752 / 10 | 5.548 / 1,081 / 14 |
| 2 | 9.428 / 746 / 10 | 5.751 / 1,104 / 14 |
| 3 | 9.630 / 751 / 10 | 6.776 / 1,059 / 14 |
| Median; wall range | 9.628; 9.428–9.630 s | 5.751; 5.548–6.776 s |

Turbo run-summary timestamps show a maximum of one versus two concurrent task nodes; actual starts varied among independent tasks, with `dispatch` following its Config dependency. `--force` bypassed the otherwise cacheable Contracts typecheck. A 200 ms process-session sampler observed `node`, Turbo, pnpm and shell descendants, aggregate sampled RSS and process counts; these are sampled peaks, not exact maxima or machine-wide memory. The minimum observed available RAM was 10,944 MiB for A and 10,952 MiB for B. One extra A/B telemetry pair after documentation edits, with the same five source commands, passed in 9.633/5.542 s; sampled load-one ranges were 0.94–1.11/1.11–1.66 and peak summed process `%CPU` estimates 251%/497%. The latter are snapshot estimates, not sustained CPU utilization. Eight online CPUs, 15,407 MiB host RAM, 4,095 MiB swap, and Docker's eight-CPU/16,155,725,824-byte allocation were observed; the shared VM has no controlled power or other-user load profile. Pure typechecking started no SQL client or task-owned container; SQL connection pressure is inapplicable to this selection and no direct `pg_stat_activity` series was collected. Three unrelated preexisting native/proxy containers stayed present; subsequent `docker stats --no-stream` showed each at 0.00% CPU and under 3 MiB. No port 5173 or native fixture belongs to the five-task graph.

**Failure and complete baseline (AC2–AC6).** A temporary, deliberate Config type error under the two-task override returned aggregate exit 2; Turbo canceled the concurrently running UI check and left no process in its command session. The original Config file was restored byte-for-byte (SHA-256 `6088eccf0694cffcb972c02e538f27e3cdf7bd07772d7fc455d3c76ba3f6fe39`). No test assertion, isolation setting, worker count, timeout, retry or native/effectful cap changed. The unchanged-source `corepack pnpm check --force --summarize` baseline passed 32/32 with zero cache hits in 489.46 s, including 45/45 Platform PostgreSQL integration files, 16/16 Platform Worker files, 37/37 root files, and the Vite/D1 restart and static checks. `/usr/bin/time` reported one largest child RSS of 1,000,744 KiB, not aggregate peak memory. The three preexisting Docker containers were still the only running containers afterward. On the completed candidate, `corepack pnpm check --force --summarize` passed 32/32 with zero cache hits in 488.05 s (Turbo summary `3KnjSRx02NXVfuXHtyhcfPUZRUo`); the Vite/D1 restart and static checks passed, and port 5173 was free after exit. The optional command in `docs/testing.md` adopts outer two **only** for the five measured pure tasks; omitting the override rolls back to the retained global one. No full-gate or hosted-runner speedup is inferred. Manual CI's explicit two-task non-native lanes remain unmeasured on GitHub runners and manual-only; their triggers and native serial command are unchanged. Cache timing gains in Task 332 are separate from these forced scheduling samples.

**Design, documentation and cleanup.** Turbo retains sole outer admission ownership, Vitest its ordinary inner pool, and resource configs their separate caps. The exact five-package filter prevents the optional override from admitting the full graph; no new scheduler, env policy, runtime state or public contract was added. `vitest.shared.ts`'s stale two-outer-task comment, `docs/testing.md`, `docs/local-development.md`, and the manual CI explanation now match the retained default and scoped measurement. Native, SQL, Worker, CLI, Vite/D1, and root test assertions remain in their existing owners; no code/test path was deleted. Focused `tests/test-lanes.test.ts` passed 9/9 under normal VM subprocess permissions, and architecture (315 source files), docs (15 active/489 task docs), queue and diff checks passed. Initial sandboxed focused lane/docs attempts failed at subprocess `EPERM`; the unchanged checks passed with the VM's normal permissions. The disposable sampler and failure scripts under `/tmp` were removed after verification; redacted sample results and logs remain there as local evidence. No cloud, hosted provider, deployment, migration/reset or CI run was performed. **Open questions: none.**
