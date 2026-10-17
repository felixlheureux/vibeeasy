# Task 331 — Focused Test Graph With a Complete Validation Gate

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [330](330-independently-selectable-project-integration-tests.md), [324](324-test-performance-baseline-and-proof-inventory.md), [327](327-static-checker-positive-fixture-isolation.md), [328](328-mcp-instruction-and-discovery-test-consolidation.md)
**Open questions:** none

## Goal

At `e636888`, the Turbo definitions for `test:unit`, `test:integration`, `test:worker`, and `test:worker:cli` depend on `^test:lanes`. A focused package/lane selection can therefore pull dependency-package aggregate tests. The full gate legitimately includes a real Vite/D1 restart journey, which should remain in the full gate without becoming an unrelated pure-helper iteration prerequisite.

Turbo coalesces identical nodes inside one run. Do not report the same dependency as executed once per incoming edge. Inspect actual expanded graph and shell-invoked nested commands; repeated execution across separate commands/jobs is a different issue.

## Scope

Follow [queue.json](queue.json) and named prerequisites. Apply [323's current-baseline applicability and local execution cadence](323-test-performance-without-coverage-loss-plan.md#current-baseline-applicability--mandatory-for-every-child); this task changes only local validation.

### Scope / choices

Expected changes: narrow Turbo dependency edges, only necessary root/package command definitions, graph tests and developer documentation. Keep full-gate tests/includes and product code unchanged. Do not introduce a new `check:fast` command unless it provides a genuinely clearer scope than existing `pnpm tasks ... --filter` and direct Vitest commands; prefer documented existing interfaces.

If a partial command is added, its name/help/output must say what it omits. No optimistic inference that all unrelated tests passed. Import-graph-only selection is insufficient for `fs`, subprocesses, retained JSON artifacts, migrations, configuration and generated source.

### Stop condition / non-goals

Stop at truthful focused selection and full-gate preservation. No custom affected-test engine, automatic cache enablement, new framework, blanket `--only`/`--parallel`, smaller renamed full gate, native scheduling change or CI activation.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued
**Priority context:** P0
**Parent:** [323](323-test-performance-without-coverage-loss-plan.md)
**Dependency context:** [324](324-test-performance-baseline-and-proof-inventory.md), [327](327-static-checker-positive-fixture-isolation.md), [328](328-mcp-instruction-and-discovery-test-consolidation.md), [330](330-independently-selectable-project-integration-tests.md)
**Continuation:** Return to [queue.json](queue.json) after delivery; child/context pointers do not admit another task or hosted work.

### Required context and exact starting map

Read parent 323, current `docs/testing.md`, `docs/local-development.md`, `docs/configuration.md`, and the historical scheduling decisions in Tasks 202–206 without reopening them.

Expected owners:

```text
turbo.json
package.json
scripts/repository-tasks.ts
scripts/bin/pnpm                         # inspect actual shim path
tests/test-lanes.test.ts                 # discovery/orchestration guard
```

Also inspect each selected package's `package.json` and Vitest configs, `pnpm-workspace.yaml`, `.github/workflows/ci.yml`, `tests/app-live-d1.ts`, and relevant generated-output consumers. The expected core diff should remain small; package script changes must be justified by this graph invariant, not opportunistic normalization.

Audited graph anchors:

```text
//#check:repo -> //#typecheck:tooling, //#test:root, control-panel#build,
                 vibeeasy-basic#build, vibeeasy-website#build, vibeeasy-game#build
//#test:root -> //#test:starter plus current package test:lanes
Auth test:lanes -> test:unit, test:integration, test:worker
Platform test:lanes -> test:unit, test:integration, test:worker, test:worker:cli
root check:repo shell -> test:starter:live-d1 then check:static
root test:packages:run shell -> direct root test:root script
```

Re-read actual commands and dependencies. A task label is not proof of the operations a nested shell executes.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One outcome: leaf commands select only intended validation and necessary prerequisites, while the repository gate retains the complete discovered proof inventory. This is an orchestration-graph change, not a new runner or changed-file prediction engine. At most three milestones across existing package scripts, Turbo graph and graph tests. If implementation starts redesigning all packages or automatic dependency analysis, split that work before proceeding.

### Engineering-quality gate

**A/B — Authority and reuse:** pnpm owns package commands, Turbo owns repository scheduling, Vitest owns file/project selection, and existing fixture preflight owns dependencies. Keep `scripts/repository-tasks.ts` as the narrow Turbo launcher; no second scheduler, shell-string evaluator or generic affected-test service.

**C — State/failure:** a genuine prerequisite failure must prevent dependent execution and return nonzero. Leaf isolation must not omit a build/type/generated artifact actually needed by that leaf. Root `check` is a complete gate, never an alias for a partial filter. Signal forwarding, child exit codes, owned cleanup and port 5173 safety remain.

**D — Trust:** preserve strict environment mode and narrow Docker/Testcontainers/CI pass-through. Do not add provider credentials, broad environment inheritance, external network or arbitrary command execution just to make a filtered command work.

**E — Tooling facts:** verify installed Turbo 2.11.7 semantics for task inheritance, `^` dependencies, package filters, no-script transit nodes, dry JSON and forwarded arguments. Verify installed pnpm flag handling and Vitest project/filename filters. Use official [task graph](https://turborepo.dev/docs/crafting-your-repository/configuring-tasks) and [run reference](https://turborepo.dev/docs/reference/run), then the pinned CLI/source. Do not use `--only` or `--parallel` as a blanket shortcut that bypasses required dependency ordering.

**F — Constants:** this task does not raise outer or inner concurrency, change timeouts, or enable caching. Task 332 owns cache semantics; Task 336 owns measured concurrency. Any new command name is a repository developer interface, not a product environment knob.

**G — Rule → owner → proof:** focused selection → expanded graph/actual launched commands; full coverage → Task 324 inventory reconciliation; valid prerequisites → clean-output invocation; failures → nonzero propagation/cancel cleanup. No product schema, UI or public REST/MCP change.

### Locked execution contract

1. Direct selected-file commands remain usable. A focused Platform unit test must not launch PostgreSQL, Wrangler, App tests or dependency integration merely because its package imports source-only shared contracts/config.
2. A focused Platform integration lane retains its actual PostgreSQL fixture and relevant runtime substitutions, but does not automatically execute unrelated dependency-package suites. Do not mock PostgreSQL to make it cheap.
3. Worker/CLI lanes retain real workerd/Wrangler proof and their correct preflights. Their graph must not silently turn into the package integration aggregate.
4. `corepack pnpm check` continues to execute the complete deterministic scope captured by Task 324: package types/tests, App worker/client tests, supported Basic/Website/Game compatibility, applicable Worker/CLI tests, dashboard build, static rules and `tests/app-live-d1.ts`.
5. Native foundation/DB/build/migration/egress, hosted/provider/OAuth and LLM proof stay in their existing explicit lanes; neither silently add them to nor delete them from ordinary validation.
6. Fresh full execution is always available and unambiguous. Caching remains disabled here; design commands so Task 332 can add a verified fresh path without nested inner commands ignoring force flags.
7. CI stays `workflow_dispatch` only. Updating a manual lane command to accurately select its existing intended owner is allowed when needed, but changing triggers, runner classes, permissions or enabling hosted automation is not.

## Behavior and acceptance

- [x] AC1: leaves no longer run unrelated dependency test aggregates, with actual expanded-graph evidence;
- [x] AC2: every baseline proof owner remains reachable from its complete/explicit gate;
- [x] AC3: genuine generated/build/fixture prerequisites and failure propagation remain;
- [x] AC4: partial commands are explicitly scoped and zero-selection cannot silently pass;
- [x] AC5: full `check` still runs App/retained-starter/Worker/CLI/static/build and Vite/D1 restart proof;
- [x] AC6: launcher signals/environment, fixed-port safety and CI trigger policy are preserved;
- [x] AC7: graph tests, representative clean leaf runs and complete fresh gate pass.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure/recovery cases

Incorrect filename/filter selects zero tests → nonzero or explicit actionable empty-selection failure, never successful validation. Missing generated input → required prerequisite runs/fails rather than stale output being consumed. Dependency failure → full gate nonzero. Child cancellation → owned process/fixture cleanup. `--` arguments → reach intended CLI only, not accidentally interpreted as package filters. Fixed-port restart proof → serial/isolated ownership retained. Foreign provider env → not inherited into ordinary execution.

## Implementation plan

### Milestone 1 — Expanded before/after graph design

Capture actual dry graphs and shell execution paths for full `check`, package lane, unit, integration, workers and native. Classify every `dependsOn` edge as a real execution prerequisite, an aggregate coverage edge or accidental broad selection. Keep coverage edges on appropriate aggregate nodes; keep only real build/fixture prerequisites on leaves.

For each removed leaf edge, name the full-gate owner that still runs those tests and the evidence that the leaf does not need their execution output. A source import does not require running the imported package's tests first. A generated artifact dependency may require a genuine build edge.

**Validate:** proposed graph has no lost test owner, no duplicate nested aggregate, no cycle and no missing generated prerequisite. Use the actual installed Turbo dry output, not hand-computed top-level string checks alone.

### Milestone 2 — Implement the smallest graph correction

Adjust dependency ownership while preserving the existing launcher and package script authority. Add focused graph regression checks to `tests/test-lanes.test.ts` (or a small adjacent test owner) that inspect expanded graphs including relevant transit nodes. Avoid recursively running the real full gate from a test that is itself in that gate; dry-run/miniature fixture verification is sufficient for structural checks.

Exercise representative leaf commands from a checkout with their generated outputs removed only from an owned disposable copy. Preserve legitimate prerequisite failure propagation. Keep actual complete commands for final validation, not a synthetic graph-only green result.

**Validate:** one representative unit file executes without DB/runtime setup; integration retains one invocation-owned PostgreSQL fixture; workers and native preserve correct ownership; full dry graph matches baseline coverage union.

### Milestone 3 — Developer selection matrix and complete proof

Document explicit command/scope/prerequisite/omitted-proof rows in current testing/developer guidance:

| Change | Iteration selection | Completion obligation |
| --- | --- | --- |
| Pure helper | named package/file unit test | affected owner plus complete fresh gate |
| Project service/SQL | selected real integration case/file | relevant race/migration owner and complete fresh gate |
| Auth/protocol | exact auth/runtime and boundary tests | all affected independent trust boundaries and complete fresh gate |
| App runtime/persistence/migrations | App worker/client and Vite/D1 restart owner | restart proof plus complete fresh gate |
| Documentation only | actual docs/static owner as needed | do not claim runtime proof from a docs check |

Do not change the repository's full completion requirement merely because a focused loop is now documented. Run `check` once on the final child diff after focused checks pass; do not run redundant full aggregates after every small edit.

## Removal and documentation

### Documentation impact

Update `docs/testing.md` / `docs/local-development.md` only for implemented selection semantics. Keep comments about caching/concurrency truthful, without pre-implementing Tasks 332/336. Record the exact root inventory and moved aggregate edges here. Preserve historical completion records and manual-only CI state.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder

Verify current command support first:

```bash
corepack pnpm check --dry=json
corepack pnpm tasks test:unit --filter=@vibeeasy/platform --dry=json
corepack pnpm tasks test:integration --filter=@vibeeasy/platform --dry=json
corepack pnpm tasks test:worker test:worker:cli test:starter --dry=json
corepack pnpm exec vitest run --config vitest.root.config.ts tests/test-lanes.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sandbox/local-d1.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/projects.integration.test.ts
corepack pnpm test:starter:live-d1
corepack pnpm check --summarize
```

Record actual selected nodes/files and launched subprocesses. Run expensive commands sequentially where resource/port ownership overlaps. Native/provider command availability and graph membership remain verified, but no hosted deployment is authorized. Run actual native proof only where a changed command affects its execution semantics, with its existing prerequisites and exact owned cleanup.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`331-focused-test-graph-and-complete-gate`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Include old/new expanded graph, moved edges, actual leaf startup counts and full inventory reconciliation under Tests.

### Completed 2026-10-16 — local graph and complete gate

- **Starting state:** `main` at `5bfe718a`, tracking `origin/main` at the same SHA; clean tracked/index/untracked checkout, no ahead commits or unrelated edits. 324, 327, 328 and 330 were complete. The historical 497 pointer is not this assignment; no 497 work was present. No cloud, provider, native or deployed operation was started.
- **Decision/research:** Pinned Turbo 2.11.7 dry JSON and CLI help, pnpm 12.5.1, Vitest 4.1.11 help, and the official Turbo [task configuration](https://turborepo.dev/docs/crafting-your-repository/configuring-tasks) / [run reference](https://turborepo.dev/docs/reference/run) establish `^` dependency, root task, filter and forwarded-argument semantics. The real source imports in selected leaves have no build-output prerequisite: an archive checkout without generated outputs ran the selected unit, integration, Worker and CLI cases after an offline lockfile install. PostgreSQL remains the integration config's one real global fixture; workerd/Wrangler use their existing configs. No launcher, package script, fixture, environment, concurrency, cache or product behavior changed.
- **Graph (AC1–AC3):** Removed the generic `test → ^test` and four `test:unit` / `test:integration` / `test:worker` / `test:worker:cli → ^test:lanes` edges. They ordered *tests*, not generated inputs. Explicit `//#test:root` edges still reach Auth/Platform `test:lanes`, Config/Contracts/DB/Dispatch/dashboard tests and starter tests; `//#test:packages:run` still names its own ordinary package owners. `test:lanes` remains the commandless Auth/Platform aggregate. The real complete `check:repo` dry graph changed from 41 to 39 nodes only by losing two non-script transit nodes; both versions have the identical **32 executable task IDs**, each executed once. Filtered Platform unit and integration each changed from seven nodes/four executable suites to **one node/one suite**; Platform `test:lanes` changed from 11 nodes/seven executables to five nodes/four executables; unfiltered Worker/CLI/starter changed from 35 nodes/seven executables to 27 nodes/four executables. Native foundation remains one independent executable node. Nested `test:starter` invokes App, Basic, Website and Game; `check:repo` invokes `test:starter:live-d1` then six static commands. These shell children are not extra Turbo nodes.
- **Focused/failure proof (AC1, AC3, AC4, AC6, AC7):** `tests/test-lanes.test.ts` passed **9/9**, including installed-Turbo expanded graphs for ten selected package/leaves and the exact 32-node full executable inventory. In the clean source checkout, `pnpm tasks test:unit --filter=@vibeeasy/platform -- src/sandbox/local-d1.test.ts` ran only Platform (1 Turbo task, 5/5 cases); the same selected integration command ran one real PostgreSQL fixture (1 task, 9/9 Project cases). A selected workerd file passed 1/1 and the Wrangler/D1 CLI file passed 3/3. Forwarded `--` filename reached Vitest. A nonexistent unit filename failed with exit 1 and explicit “No test files found”. In the disposable checkout, a deliberately failing root prerequisite exited 9 and prevented its dependent Platform unit task from starting; no source candidate used that probe. The original fixed port 5173 was free before the gate. The unchanged launcher forwards signals/exits, Turbo retains strict environment mode and narrow pass-through, and CI remains `workflow_dispatch` only. No secret injection or hosted fixture was used.
- **Complete inventory (AC2, AC5, AC7):** Fresh `corepack pnpm check --summarize` on the final executable candidate passed **32/32, zero cached, 8m14.042s**. The observed Vitest summaries total **223 files/2,338 cases**, plus Website's two Node tests and the non-Vitest Vite/D1 restart. This is the current post-325–330 denominator; 324's historical 222/2,345 is not a claim of identical test cases after those authorized changes. Platform integration passed 45 files/521 cases, Platform unit 57/660, Platform Worker 16/87 plus App-auth runtime 1/13, CLI 1/3, dashboard 24/396, and root 37/377. App/Basic/Game tests, Auth, Config/Contracts/DB/Dispatch, typechecks, Basic/Website/Game/dashboard builds and all static owners passed. The `check:repo` tail reported **“Fresh Vite env.DB sees the migrated table and retained row.”** The fixed port was serial inside that one complete gate. Native foundation/DB/build/migration/egress, provider/hosted/OAuth-browser/LLM remain separately owned explicit lanes and were not mislabeled as full-gate proof.
- **Affected checks and cleanup:** `corepack pnpm typecheck:tooling`, `corepack pnpm check:architecture`, targeted Biome, `corepack pnpm docs:check` and `git diff --check` passed. An initial focused run was blocked by the tool sandbox's child-spawn `EPERM` and the dry JSON capture buffer; the helper now supplies a bounded 10 MiB capture and the selected test passed with local subprocess access. A first tooling typecheck caught a possibly undefined tuple element; `as const` fixed it and the check passed. The separate minimal Turbo fixture was invalid in single-package mode and then stalled before its script; it was interrupted and replaced with the successful failure probe in the disposable repository checkout. The owned clean checkout, fixture and temporary graph/gate logs were removed after recording bounded evidence above. No owned PostgreSQL container or port 5173 listener remains; the three pre-existing workerd containers were preserved. Docs owners `docs/testing.md` and `docs/local-development.md` now state actual one-task outer cap and focused/completion selection; no public product/configuration contract changed. No stale source paths were retained or new command added. Open questions: none.
