# Task 200 — Restore Parallel Test Reliability After Sandbox 1.0 Migration

**Priority:** P0 — after Tasks 195–199, before Task 193.
**Parent:** [188](188-sandbox-sdk-1-migration-plan.md).
**Predecessor:** completed [175 — Reliable Parallel Check and Dashboard Tests](175-parallel-check-dashboard-test-reliability.md) remains closed.

## Goal

Make the default repository verification reliable again after the Sandbox 1.0 migration introduced a new test-concurrency/resource-contention failure, without reopening Task 175, globally serializing the suite, weakening assertions, or hiding native-runtime coverage.

This task owns the **new migration-era concurrency problem** only.

Task 175 fixed an earlier dashboard/jsdom async-observation issue under overlapping workspace tests. Its diagnosis, 3-second Testing Library observation budget, lifecycle regressions and completion evidence remain valid historical work unless current evidence directly proves a regression in those exact owners.

The Sandbox 1.0 branch added materially different pressure:

```text
native Container/workerd runtime tests
new ProjectSandbox DO tests
more process-supervision/file/network coverage
Docker-backed native suite
additional generated-config/type work
same root pnpm recursive workspace overlap
```

The dedicated native suite already uses:

```ts
fileParallelism: false
```

because local container capacity is shared. That is a legitimate suite-local constraint, but it does **not** prove the surrounding root/workspace concurrency is currently safe or optimally bounded.

---

# Starting point

Review branch:

```text
migrate-sandbox-1
```

after Tasks 195–199 are complete.

Current root verification topology at authoring:

```text
corepack pnpm check
  → typecheck
  → pnpm -r --if-present test
      → @vibeeasy/platform test
          → test:unit
          → test:runtime
          → test:integration
      → auth tests
      → dashboard tests
      → other workspace tests
  → dashboard build
  → starter live-D1
  → conventions / architecture / lint / docs / config / sandbox parity
```

Platform ordinary tests are internally sequential at the script level:

```text
test:unit && test:runtime && test:integration
```

but root pnpm still runs multiple workspace test scripts concurrently.

The explicit native Docker-backed suite is separate:

```bash
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox
```

and currently configures `fileParallelism: false`.

Do not assume the new failure comes from that explicit suite merely because it is resource-heavy. Prove the actual concurrent processes/runners involved in the observed failure.

---

# Why this is a new task instead of reopening 175

Task 175 diagnosed:

```text
dashboard integration assertions
+ 1-second Testing Library observation budget
+ overlapping workspace load
→ correct but late DOM completion
```

and fixed it without global serialization.

Task 200 must distinguish that completed issue from any new post-migration failure such as:

```text
workerd/Miniflare capacity contention
Docker/container admission contention
shared local image/container resources
nested Vitest worker oversubscription
Testcontainers/PostgreSQL contention
port/resource ownership collision
runtime teardown overlap
native test fixture leakage
new dashboard lateness caused by heavier sibling runners
or a real lifecycle race exposed only under parallel load
```

Do not copy Task 175's solution automatically.

---

# Required context

Read current:

```text
tasks/175-parallel-check-dashboard-test-reliability.md
tasks/188-sandbox-sdk-1-migration-plan.md
tasks/190-sandbox-1-execution-files-processes.md
tasks/192-sandbox-1-workspace-integration-cleanup.md
tasks/194-sandbox-1-review-remediation-gate.md
tasks/195-*.md through tasks/199-*.md

docs/testing.md
docs/local-development.md
docs/configuration.md

package.json
pnpm-workspace.yaml

apps/platform/package.json
apps/platform/vitest.config.ts
apps/platform/vitest.runtime.config.ts
apps/platform/vitest.integration.config.ts
apps/platform/vitest.sandbox-native.config.ts

apps/control-panel/vitest.config.ts
apps/control-panel/test/setup.ts
apps/auth/vitest.config.ts

tests/runtime/**
apps/platform/tests/runtime/**
apps/platform/tests/integration/**
```

Inspect actual CI configuration and the current machine/container limits used for reproduction.

Refresh all files before editing. Preserve newer correct changes from Tasks 195–199.

---

# Locked decisions

## Do not reopen or rewrite Task 175

Task 175 remains completed historical evidence.

If the exact old dashboard failure reappears, record whether it is:

```text
same mechanism
or
new resource pressure exposing the same observation point
```

and fix the current owning concurrency/resource layer where possible.

Do not silently increase the dashboard wait budget again unless fresh evidence proves the existing 3-second observation budget is itself no longer appropriate and no lifecycle/resource fix owns the regression.

## Keep useful parallelism

Do not solve this by making the default repository check globally serial:

```text
pnpm_config_workspace_concurrency=1
fileParallelism=false everywhere
maxWorkers=1 everywhere
run dashboard last
sleep between suites
retry failed tests automatically
```

Those may be diagnostic controls only.

A targeted concurrency budget is allowed when measurement proves a specific runner/resource owner is oversubscribed.

## Native suite remains explicit unless evidence justifies integration

Do not add `test:runtime:sandbox` to ordinary `pnpm check` merely as part of this reliability task.

Task 194/199 may require running it explicitly for native correctness; that is separate from the deterministic default gate.

If the new concurrency bug is in the explicit native suite itself, fix that suite's resource lifecycle without making ordinary checks depend on Docker.

## Do not weaken test meaning

No:

```text
.skip
.only
blanket retries
catch-and-ignore
larger arbitrary sleeps
weaker assertions
mocking away workerd/native boundaries
removing StrictMode
removing cancellation/isolation assertions
changing production retry/readiness behavior merely for tests
```

A scheduling fix must preserve discovery, assertions and failure exit semantics.

---

# Milestone 1 — Reproduce and identify the new contention owner

## Establish the baseline

Record:

```text
branch SHA
Node / pnpm / Vitest / Wrangler / workerd / Miniflare versions
OS / architecture
host CPU/RAM
Docker CPU/RAM if used
effective pnpm workspace concurrency
effective Vitest worker counts per runner/project
number of simultaneous test worker processes
whether native Docker suite was running concurrently or separately
```

Run the failing default command repeatedly in fresh processes.

Minimum:

```text
3 default parallel corepack pnpm check runs
dashboard-alone control
Platform-alone control
workspace-concurrency=1 diagnostic control
```

If the reported failure involves the explicit native suite, add:

```text
native-suite alone
native-suite repeated
native-suite concurrently with the specific competing runner
```

Do not retry until green. Preserve failed samples.

## Capture the actual failure class

For every failure, classify:

```text
assertion timeout after correct late completion
request never started
request cancelled
unhandled request
worker/process crash
Miniflare/workerd startup failure
container admission/resource failure
Docker resource collision
port collision
PostgreSQL/Testcontainers contention
teardown leak
OOM / memory pressure
event-loop starvation
filesystem/image race
other demonstrated mechanism
```

Capture safe bounded diagnostics only.

Do not infer CPU contention from "serial passes." Measure actual overlap and resource pressure.

## Compare scheduling layers independently

The relevant layers are separate:

```text
pnpm workspace concurrency
Vitest workspace/project workers
Vitest file parallelism
Cloudflare Vitest/workerd isolation
Docker/native-container capacity
Testcontainers PostgreSQL
browser workers if present
```

Change one variable at a time during diagnosis.

Examples of valid experiments:

```text
same root workspace overlap + reduced Platform runtime worker count
same Platform worker count + reduced dashboard worker count
native fileParallelism true/false
native suite overlapping one sibling runner versus alone
pnpm workspace concurrency 1 as diagnostic control only
```

Do not make all layers serial and call the result causal evidence.

**Gate:** identify one demonstrated owner/mechanism, or document precisely why reproduction is blocked. No speculative permanent scheduling change.

---

# Milestone 2 — Fix the smallest owning concurrency/lifecycle boundary

Choose based on evidence.

## If nested worker oversubscription owns it

Set a targeted finite worker budget at the runner that creates the pressure.

Requirements:

```text
- keep root workspace overlap where feasible;
- retain >1 useful worker when resource limits permit;
- document effective worker count, not just config syntax;
- distinguish maxWorkers from in-file maxConcurrency;
- verify Cloudflare Vitest project inheritance rather than assuming it.
```

Prefer a runner-local configuration over a global root serialization knob.

## If native/workerd resources own it

Fix lifecycle/resource ownership:

```text
unique owned resources
bounded startup/admission
deterministic cleanup
no cross-file shared mutable singleton
no stale container/image identity collision
no lingering proxy/container/workerd process after teardown
```

Keep `fileParallelism: false` only if actual provider/local-runtime ownership requires one file at a time. Document why.

If safe parallelism is possible with per-file unique resource ownership, prefer that over serialization only when it remains simpler and reliable.

## If dashboard waits are the symptom

Do not automatically increase `asyncUtilTimeout`.

First prove whether the dashboard's request/render lifecycle is still correct and merely delayed by the new sibling load.

If a new migration-era runner is causing unreasonable starvation, fix that runner's concurrency budget instead.

Only change the UI test observation budget if measured correct completion legitimately exceeds the current finite budget on supported developer/CI resources after the new resource owner is correctly bounded.

## If teardown/race owns it

Fix teardown at the actual lifecycle owner.

Prove:

```text
all owned workers/processes/containers are awaited or terminated
pending Query/Router/MSW operations are cancelled
workerd/Miniflare instances are disposed
Docker resources are uniquely owned and removed
temporary ports/files are released
later tests cannot observe prior test work
```

No sleeps as teardown substitutes.

---

# Milestone 3 — Prove reliable default overlap and migration gates

Run at least:

```text
5 consecutive fresh-process corepack pnpm check
```

with no shell concurrency override and no automatic test retries.

Record for every run:

```text
SHA
pass/fail
elapsed time
workspace overlap
effective worker counts
test counts
failure stage if any
peak process count / relevant resource evidence
```

Also run:

```bash
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox
corepack pnpm test:conventions
corepack pnpm check:architecture
corepack pnpm docs:check
git diff --check
```

The native suite is explicit additional evidence and is not merged into default `check`.

If Tasks 195–199 changed native image/runtime behavior, rebuild/use the exact current image required by their verification before claiming the native suite passed.

Compare timing with:

```text
pre-fix default samples
post-fix default samples
fully serial diagnostic control
```

Do not compare an early-aborting failed run as though it were a complete successful wall time.

Five green samples demonstrate the tested sample only; do not claim flakiness is mathematically eliminated.

---

# Expected change surface

Likely:

```text
one or more existing Vitest configs
possibly package test scripts if the demonstrated owner is script-level
narrow lifecycle/setup/teardown helper
focused regression test
docs/testing.md
this task completion evidence
```

May change root scheduling only if measurement proves root workspace scheduling is the smallest correct owner and the chosen setting retains useful parallelism.

Do not modify product runtime constants, quotas, auth, MCP schemas, dashboard UX, Sandbox public behavior or database schemas merely to make tests pass.

---

# Acceptance criteria

- [ ] The new post-Sandbox-migration parallel failure is reproduced or an exact reproduction limitation is documented.
- [ ] Evidence distinguishes this issue from completed Task 175's original dashboard wait problem.
- [ ] The actual concurrency/resource/lifecycle owner is identified with measured overlap rather than inferred from a serial pass.
- [ ] The fix is targeted; default repository checks retain useful parallelism.
- [ ] No global serialization, blanket retry, arbitrary sleep, hidden serial lane or weakened assertion is required.
- [ ] Dashboard/API/Auth/native test semantics remain unchanged unless a real lifecycle defect is fixed at their production owner.
- [ ] Native Docker/workerd resource ownership and cleanup are explicit when they contribute to the failure.
- [ ] At least five consecutive fresh default `corepack pnpm check` runs pass without concurrency overrides.
- [ ] Platform-alone, dashboard-alone and explicit native-runtime suites pass at the final SHA.
- [ ] Before/after/serial-control evidence and effective worker/resource counts are recorded.
- [ ] CI/resource-profile limitations are stated honestly.
- [ ] Task 193 remains blocked until this reliability task and review gate 194 are complete.

---

# Documentation impact

Update `docs/testing.md` with only the durable result:

```text
which runner/resource owns the bound
why the selected parallelism is safe
how to run the default and explicit native suites
what must remain separate
```

Do not preserve temporary debugging commands as normal developer workflow.

---

# Stop / completion report

Report exactly:

```text
Implemented:
Baseline SHA/environment:
New failure reproduced:
How it differs from Task 175:
Diagnosed concurrency owner:
Rejected alternatives:
Scheduling/lifecycle change:
Effective worker/resource counts:
Focused tests:
Default parallel run table:
Native suite evidence:
Serial diagnostic comparison:
Assertion/discovery preservation:
CI limitations:
Docs impact:
Deviations:
Follow-ups intentionally not done:
```

Stop when default verification is reliably parallel for the demonstrated reason and Task 193 can consume trustworthy green gates. Do not deploy the Sandbox migration in this task.

Task 197 local evidence (2026-10-03): first rebuilt-image aggregate native run passed 24/24 (208.63 seconds). A final run overlapping the successful 956-test default check passed 23/24: starter D1 failed at first install after source writes with `exec() cannot be called on a container that is not running`. The unchanged aggregate rerun passed 23/24 (229.95 seconds): starter D1 passed, semantic test dependency install returned bounded unknown/exit -1 before role startup. The unchanged semantic test passed in isolation (28.91 seconds). Bounds/assertions were preserved; these observations do not establish a root cause. See Task 197 for receiver-fencing changes and proof boundaries.
