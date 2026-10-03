# Task 200 — Restore Parallel Test Reliability After Sandbox 1.0 Migration

**Priority:** P0 — after Tasks 195–199, before Task 193.
**Parent:** [188](188-sandbox-sdk-1-migration-plan.md).
**Predecessor:** completed [175 — Reliable Parallel Check and Dashboard Tests](175-parallel-check-dashboard-test-reliability.md) remains closed.
**Architecture handoff:** Task 200 remains the diagnosis/evidence record. The user selected a full Cloudflare-style test architecture refactor rather than further ad-hoc worker tuning; [201](201-cloudflare-style-test-architecture-refactor.md) and children 202–206 own the implementation. Task 206 must reconcile this task's final acceptance before Task 200 closes.

**Status:** Closed by operator acceptance in Task 206, with remaining repetition requirements explicitly waived. Historical diagnostic evidence is preserved; implementation superseded by Tasks 201–206. Native fixture ownership recording and deterministic/egress separation work remain valid inputs. Do not continue package-by-package worker-cap experiments here. Task 206 owns final scheduling/reliability proof and must reconcile this task before 193.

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

This checklist describes the current final gate, not historical successful samples. Earlier run tables remain evidence for their recorded source/configuration; later failures mean they cannot satisfy post-diagnosis acceptance.

- [x] The new post-Sandbox-migration parallel failure is reproduced or an exact reproduction limitation is documented.
- [x] Evidence distinguishes this issue from completed Task 175's original dashboard wait problem.
- [ ] The actual concurrency/resource/lifecycle owner is identified with measured overlap rather than inferred from a serial pass.
- [ ] The fix is targeted; default repository checks retain useful parallelism.
- [x] No global serialization, blanket retry, arbitrary sleep, hidden serial lane or weakened assertion is required.
- [x] Dashboard/API/Auth/native test semantics remain unchanged unless a real lifecycle defect is fixed at their production owner.
- [x] Native Docker/workerd resource ownership and cleanup are explicit when they contribute to the failure.
- [ ] At least five consecutive fresh default `corepack pnpm check` runs pass without concurrency overrides at the final SHA/configuration.
- [ ] Platform-alone, dashboard-alone and explicit native-runtime suites pass at the final SHA.
- [ ] Final before/after/serial-control evidence and effective worker/resource counts are recorded.
- [x] CI/resource-profile limitations are stated honestly.
- [x] Task 193 remains blocked until this reliability task and review gate 194 are complete.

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

## Implementation and measured evidence — 2026-10-03

**Implemented:** Replaced the native fixture's teardown-only Docker history query with a bounded live creation recorder. Docker retains only 256 historical events, including exec activity; querying history after this exec-heavy suite loses early main-container receipts and consequently leaves their proxies behind. The repaired fixture proves subscription readiness with a never-started owned marker, records creation IDs throughout the run, handles proxy-before-main order, awaits observer shutdown and checks ID/name/image before removal. It retains the existing unique-image ownership model. Observer failure, incomplete/malformed input and record/line overflow fail acceptance while cleanup still attempts the recorded owned resources. Startup failure also cleans the observer, recorded marker and run image tag. No product runtime or scheduling behavior changed.

**Baseline SHA/environment:** Clean `migrate-sandbox-1` at `81a7006bde6e3a1a269de575652372adef073733`; final proof uses that SHA plus this Task-200 working-tree diff. Darwin arm64, eight host CPUs, 16 GiB RAM; Docker eight CPUs and 8,319,770,624 bytes. Host Node 24.19.0, pnpm 12.5.1, Vitest 4.1.11, Cloudflare Vitest plugin 1.2.2, Wrangler 4.136.2, workerd 1.20260921.1, Miniflare 5.20260921.0-alpha, Sandbox/Files 1.0.0. Native compatibility date 2026-09-21; linux/amd64 guest Node 24.21.0. Cached dependencies and existing desktop/Docker workloads were retained. No developer services or historical containers were stopped.

**New failure reproduced:** All three initial default checks passed, with 974 tests each. The reported migration-era ordinary-check failure was not reproduced after Tasks 195–199; its original failing command log and contemporaneous load profile are unavailable here. A native-alone baseline failed 2/28, and an additional native/default overlap experiment failed 4/28. Neither sample is counted as a pass. Native cleanup loss was independently reproduced: at one observation, live capture contained 26 creation receipts while Docker history retained only two. At baseline teardown, 55 owned creation records left nine running proxies, approximately 101 MiB and 46 guest processes. Those nine were subsequently removed using their captured stable identities and checked name/image. Older proxy resources have no retained ownership receipts in this run and were left untouched.

**How it differs from Task 175:** No dashboard DOM observation failure occurred, and its 3-second budget, lifecycle regressions and completed record are unchanged. The reproduced cleanup defect belongs to the Docker-backed native fixture introduced during migration, not Query/Router/MSW. The native failure samples involve execution/startup/role/readiness/network stages rather than a correct late dashboard commit.

**Diagnosed concurrency owner:** `apps/platform/tests/runtime/native-container-setup.ts` owns native resource cleanup; its retrospective event-history assumption was false. This is a demonstrated accumulating resource leak, not proof that the leak caused any particular command/readiness failure or the earlier reported default-check failure. The latter causal attribution remains unproven.

**Rejected alternatives:** No speculative worker cap, root serialization, dashboard wait inflation, automatic retry, error filter, test skipping, changed production deadline or assertion weakening. A serial pass does not establish a contention cause. Historical containers were not deleted by prefix or image alone.

**Scheduling/lifecycle change:** Root pnpm workspace overlap and all Vitest file/worker policies remain unchanged. Native `fileParallelism: false` remains local to its explicit shared-Docker suite. The only lifecycle change is live fixture ownership capture and owned observer/marker teardown. Fixture-local bounds are 16 KiB per event line and 2,048 creation identities; CLI/subscription startup is bounded to the existing 20-second Docker command budget, with a five-second observer termination grace before SIGKILL. No new environment variable, runtime quota or provider abstraction exists.

**Effective worker/resource counts:** `workspace-concurrency` was unset, with the normal four workspace-script admission slots; `VITEST_MAX_WORKERS` and pnpm/npm workspace override variables were unset for default samples. Pinned Vitest source resolves the active run budget to `availableParallelism() - 1`, seven here. Dashboard's same-order Node/jsdom projects share the runner budget; observed initial dashboard child count was six, then three UI children. Platform Node tiers observed seven children and ordinary Cloudflare runtime observed six workerd processes for six files. Native observed one workerd process. The five final defaults each observed 13 simultaneous Node worker children, 33–34 check-tree processes and up to six workerd processes. One Platform process sample showed eight children during runner lifecycle overlap; process counts are not active-file counts. Early baseline instrumentation did not recognize the installed `workers/forks.js` path, so its recorded zero worker count is a measurement limitation, not evidence of serial execution. Final samples use the correct path.

**Focused tests:** Four deterministic recorder regressions passed: early ownership beyond 256 events/unrelated-resource exclusion, split UTF-8/JSON and startup replay, malformed/incomplete evidence, and finite line/identity bounds. Root discovery executes them through `vitest.root.config.ts`; Biome and tooling TypeScript explicitly include the new test and fixture. Tooling typecheck, test conventions, architecture, docs and `git diff --check` passed. Platform-alone passed 623 tests in 36.16 seconds; dashboard-alone passed 68 tests in 9.59 seconds.

**Default parallel run table:** Fixed fresh-process samples, no retries or workspace overrides. All full gates include the dashboard build, starter live-D1 and structural/config/image parity checks. Counts are summed reported tests, not a coverage metric.

| Sample | Result | Seconds | Tests | Peak check processes | Peak Node workers | Peak workerd | Peak check RSS MiB |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline 1 | Passed | Not timed | 974 | Not sampled | Not sampled | Not sampled | Not sampled |
| Baseline 2 | Passed | 67.64 | 974 | 33 | Measurement unavailable | 6 | 3,340.8 |
| Baseline 3 | Passed | 80.10 | 974 | 33 | Measurement unavailable | 6 | 3,068.7 |
| Final default 1 | Passed | 81.07 | 978 | 33 | 13 | 6 | 3,241.0 |
| Final default 2 | Passed | 91.48 | 978 | 33 | 13 | 6 | 2,998.4 |
| Final default 3 | Passed | 104.33 | 978 | 33 | 13 | 6 | 2,675.9 |
| Final default 4 | Passed | 99.85 | 978 | 33 | 13 | 6 | 2,786.4 |
| Final default 5 | Passed | 91.18 | 978 | 34 | 13 | 6 | 2,872.2 |

**Native suite evidence:** Explicitly rebuilt current guest inputs with the documented linux/amd64 Docker command. Image manifest list `sha256:209c6fee9a2e20ee3161198f987077df1ca67f268ec633495f79aac8a209c421`, config `sha256:b2407345e281f17d000d48cf371f2c94924f6d61f7b125b628106c9d8777b7e8`; no guest inputs changed in this task. The initial native-alone baseline failed 2/28 in 332.69 runner seconds (336.12 measured seconds): the 1.5-second remote-deadline fixture returned truthful unknown/timeout but no truncation, and the short-lived shell/zombie fixture reported native supervision failure. The repaired native-alone run passed 28/28 in 307.97 runner seconds (314.04 measured seconds), with 56 owned creations and zero resources remaining. The final standalone run after all fixture changes passed 28/28 in 287.36 runner seconds (292.82 measured seconds), again with 56 owned creations and zero remaining resources. It used one workerd process, at most 22 owned host processes and 712.9 MiB peak command-tree RSS. The unchanged native test assertions passed in both standalone post-fix samples; neither pass proves the earlier native failures were caused by the ownership leak.

The overlap experiment failed 4/28 in 385.62 runner seconds (392.93 measured seconds), while all five ordinary checks passed. Failures: starter dev-role restart readiness returned `execution.outcome_unknown`; the combined spawn-failure/corrupt-record test exceeded its 30-second test deadline; concurrent dev-role startup exceeded its original 10-second command deadline; npm-registry curl completed with exit 35/HTTP 000. It still left zero of 55 owned creations behind. These failure categories are observed, not proof of CPU saturation, a particular lifecycle defect or an upstream TLS cause. No unknown command was replayed or coerced to success. Capture preserves failed samples and safe failure excerpts; detailed local diagnostics stay outside the repository.

**Serial diagnostic comparison:** The workspace-concurrency-one full check passed 978 tests in 93.13 seconds, with seven Node workers, six workerd processes, 23 check-tree processes and 1,872.7 MiB peak check RSS. Two timed baseline defaults ranged 67.64–80.10 seconds; five finals ranged 81.07–104.33 seconds, median 91.48. Baselines had no simultaneous native suite; the explicit native overlap experiment intersected the later serial control/final default sequence. These are different load conditions, so the timing difference is not an estimate of patch overhead or proof that serialization improves reliability. RSS/CPU samples are per command tree, exclude Docker guest memory and are not machine-wide saturation evidence. The observer adds one owned CLI process only to the explicit native suite.

**Assertion/discovery preservation:** Existing test bodies, command/readiness deadlines, scopes, StrictMode, cancellation/isolation assertions and provider/runtime boundaries are unchanged. No native coverage entered ordinary `check`. The four new root tests explain the change from 974 to 978 reported tests.

**CI limitations:** Local shared desktop/Docker evidence only. `.github/workflows/ci.yml` is manual-only and was not executed. No dedicated clean Docker host or matched historical failing load profile was available; the existing older proxies were not adopted/deleted to manufacture a clean environment.

**Docs impact:** Updated `docs/testing.md` to explain live bounded ownership recording, readiness/cleanup and the separate ordinary/native resource owners. Test commands and developer setup are unchanged. Temporary measurement/probe scripts and raw diagnostics are not added to the repository.

**Research:** [Docker events documentation](https://docs.docker.com/reference/cli/docker/system/events/) documents the 256-event retrospective bound and live JSON-lines subscription; this directly invalidates the old cleanup query. [Vitest worker configuration](https://vitest.dev/config/maxworkers), [file parallelism](https://vitest.dev/config/fileparallelism) and [pnpm recursive concurrency](https://pnpm.io/cli/recursive) were checked against pinned source, including Vitest's seven-worker calculation and shared project pool. [Cloudflare testing configuration](https://developers.cloudflare.com/workers/testing/vitest-integration/configuration/), available [upstream changelog](https://github.com/cloudflare/workers-sdk/blob/main/packages/vitest-plugin/CHANGELOG.md) and pinned `CloudflarePoolWorker.start/stop` show a Miniflare lifecycle per worker and disposal at stop. The web changelog snapshot predates installed 1.2.2; the exact release page was unavailable and no dependency change was inferred from it. No upstream guarantee of native success under overlapping host load was assumed.

**Deviations:** First baseline wall time and early baseline Node-worker counts were not measured correctly; later measured samples make the limitation explicit. No permanent scheduling change is justified by three initially green ordinary checks. Cleanup is proven, but native failure causality remains unresolved; this task remains open instead of treating repeated default success as complete remediation.

**Follow-ups intentionally not done:** No Task-175 reopening, product runtime/readiness adjustment, historical Docker purge, deployment, Task-194 combined same-Project journey, Task-193 cutover/namespace retirement or Test1 root-cause claim. Continue Task 200's native failure diagnosis before closing the reliability gate; 194 and 193 remain blocked.

## Continuation evidence and handoff — 2026-10-03

Baseline for this continuation: clean `7933eb9a2cadd4529a0e64987d67184145236c63`. Same Node 24.19.0 / pnpm 12.5.1 / Vitest 4.1.11 / Cloudflare test plugin 1.2.2 / Wrangler 4.136.2 / Sandbox 1.0.0 and eight-CPU, 16-GiB Darwin arm64 host. Docker reports eight CPUs and 8,319,770,624 bytes. Retained the existing prebuilt amd64 image and historical local workloads/resources; no guest inputs changed. No cloud deployment or historical-container purge occurred.

| Experiment | Default check | Native suite | Measured command seconds |
| --- | --- | --- | --- |
| Original scheduling, simultaneous fresh starts | Passed, 978 tests | 27/28; semantic restart readiness probe became unknown | Default 128.05; native 317.87 |
| Platform-only Node budget 3, simultaneous fresh starts | Passed, 978 tests | 28/28 | Default 99.41; native 373.34 |
| Original scheduling restored, simultaneous fresh starts | Passed, 978 tests | 24/28 | Default 129.74; native 389.56 |
| Platform-only budget 3, native alongside fixed sequence of up to five checks | Checks 1–2 passed, 978 tests each; check 3 failed; sequence stopped | 20/28 | Defaults 163.90 / 126.89 / 66.34 (last aborted); native 414.12 |

A narrower control ran the unchanged semantic, spawn-failure/corrupt-record and concurrent-role cases alongside ordinary Platform tests: all three selected native cases and all 623 Platform tests passed, 85.11 seconds overall. The native runner intentionally left 25 other cases unselected for this diagnostic; this is not aggregate acceptance. Expected native rejection console messages in that control were not failed assertions.

The reversal's four native failures were: the 1.5-second deadline fixture returned unknown/timeout without the required truncated output; source I/O exceeded its original deadline; semantic TypeScript installation returned exit -1 (registry metadata request reported 11,809 ms); and registry HTTPS returned exit 35/HTTP 000. The original-scheduling readiness failure was specifically the two-second supervised curl probe in `waitForRolePort`, after semantic role restart. The final capped aggregate additionally failed descendant settlement, file-pin interruption and concurrent role cases, first starter D1 migration completion, and network command completion. Unknown results remained unknown and were never replayed or converted to success.

Check 3 of the capped sequence reproduced an ordinary-check failure: dashboard `projects.test.tsx`, "teaches each client, copies only text, and observes Projects before keeping help discoverable", exceeded its **five-second whole-test deadline**. This is different from Task 175's original one-second DOM observation failure. The existing three-second Testing Library budget and all dashboard assertions remain unchanged. The exact stalled interaction/request has not yet been instrumented, so lateness versus lifecycle failure is unresolved.

**Rejected scheduling change:** Temporary `maxWorkers: 3` settings in Platform's Node unit and PostgreSQL integration configs reduced their observed pools from seven workers to three, but did not provide reliable overlap. Both configs and their provisional documentation were restored. No permanent worker cap, retry, serialization, timeout increase or test weakening remains. Earlier isolated success with the cap is not causal proof.

**Measured remaining pressure:** Original default check trees peaked at 33 processes, 13 Node workers and six workerd processes, with 2,562.6–2,838.6 MiB RSS. Platform-only capping still left an earlier Contracts/Config cohort at thirteen Node workers; their observed pools were seven and six. Root workspace admission remained the default four scripts. Native used one workerd worker and serialized files. Host load averages and swapping increased during overlap; e.g. the first original-scheduling experiment recorded 36,757 additional 16-KiB swap-in pages and peak one-minute load 21.31. The single successful capped overlap still recorded 50,982 additional swap-in pages and peak load 45.89, so those aggregates do not explain success/failure by themselves. A sampled Docker VM had about 4.25 GiB available memory, no memory PSI stall and CPU PSI avg10 4.04%; this is a sample, not proof about every failure instant. Existing desktop workloads and historical containers remain confounders. Check-tree RSS/CPU excludes guest memory and is not a machine-wide saturation measurement.

**Cleanup:** Every completed aggregate above recorded zero remaining owned Docker resources (56 creation identities in the first three runs, 55 in the final failed run). This supports the earlier recorder repair while disproving any claim that clean teardown alone fixed native reliability. Historical unrelated/unreceipted resources were left untouched.

**Retained change:** Added `--show-error` to the bounded native registry curl so a future completed TLS failure includes diagnostic stderr. The final aggregate failed earlier with an unknown native command, so it supplied no new TLS diagnosis. Assertions, command bounds, registry target, public/product code and the image are unchanged.

**Research:** Rechecked current official native Container exec documentation, Docker stats, Vitest worker configuration, pnpm recursive concurrency, Cloudflare test configuration and the available plugin changelog. Pinned plugin source creates/disposes Miniflare at pool-worker start/stop; no dependency upgrade or upstream concurrency guarantee was inferred. The current failure owner is still not demonstrated. The next proposed diagnostic was to measure/bound the earlier Contracts/Config and dashboard Node pools as well as Platform, while preserving root overlap and workerd/native policies; that broader experiment was **not implemented or run** before the user requested this handoff.

Raw local evidence: `/tmp/vibeeasy-task200-{resume,bounded,reversal}-{default,overlap}.{log,json}`, `/tmp/vibeeasy-task200-final-cap-default-{1,2,3}.{log,json}`, `/tmp/vibeeasy-task200-final-cap-overlap.{log,json}`, their `*-probe.json` ownership summaries, `/tmp/task200-{pressure,bounded-pressure,reversal-pressure}.jsonl`, and `/tmp/task200-control-standard-{0,1}.log`. Temporary scripts remain outside the repository. CI was not run. Task 200 remains open; 194 and 193 remain blocked. No Task-175 reopening, historical Test1 root-cause claim or production/runtime behavior change is justified by this evidence.


## Operator-accepted Task-206 closeout — 2026-10-03

The user directed us to move on during Task 206's repeated acceptance. This gate is closed by explicit operator acceptance with the remaining repetitions waived; this is not a claim that every original acceptance checkbox was proven. [Task 206](206-test-architecture-ci-acceptance.md#implementation-and-operator-accepted-closeout--2026-10-03) records exact configuration, versions, counts, timings, resource samples, failed fixture/launcher experiments and skipped work. Four final-configuration default checks passed (992 tests each), independent package and Worker lanes passed, and the combined same-owned-Project F1–F5 native/PostgreSQL journey passed. GitHub CI remained suspended/manual-only and unexecuted as requested. Task 193 is next; deployment/retirement and shared-resource mutation were not performed.

Task-200 reconciliation: live creation receipts fixed the demonstrated retrospective Docker ownership leak; offline native/explicit egress separation removes public registry availability from deterministic correctness; Turbo outer admission and shared finite Node/workerd budgets replace unbounded nested package scheduling. Actual final task overlap peaked at two, Node workers at four and default workerd at two, versus historical 13 Node workers/six workerd. This is measured resource reduction, not proof that one mechanism caused every historical failure. External TLS/provider variability and Test1's historical cause remain unproven. Final repeated native/overlap, egress, the fifth final default and new matched serial control were stopped/waived, so reliability beyond the recorded samples remains unverified. Existing Task-200 raw failure tables, serial comparison and Task-194 destruction erratum remain intact; Tasks 195–199 are not reopened. The prior automatic retained-lease recovery could destroy ephemeral source; ordinary settled conflicts now release ownership, while unresolved durable command effects remain fail-closed.
