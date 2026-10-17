# Task 536 — Find local validation failures early and eliminate bookkeeping reruns

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [337](337-test-performance-and-coverage-preservation-acceptance.md), [535](535-typed-semantic-runtime-tooling.md)
**Open questions:** none

## Goal

Make the existing complete local gate discover inexpensive contract, formatting and compiler failures before expensive suites, with each required check owned once. Finish code generation/formatting before validation and retain valid executable-code evidence across completion bookkeeping.

Task 499's reported run repeatedly rediscovered a 2,048-byte instruction limit, a required phrase, and a tooling import/type error late in the full gate. The existing pure instruction test covers both text failures. Task 337 measured one full gate at 492.80 seconds; this is a baseline observation, not a promised current duration.

## Scope

| Boundary | Task-specific contract |
| --- | --- |
| Expected changes | Existing root package scripts, Turbo dependency graph and repository launcher; only the minimal early-check split needed by real dependencies |
| Necessary adjacent changes | Existing lane/selection tests, runner-independent validation instructions and exact command mapping |
| Excluded work | Runner validation lifecycle owned by 537; cache expansion owned by 538; product behavior; blanket concurrency increases; cloud test changes |
| Environment / publication | Local VM checks and Git delivery; no cloud/provider invocation, CI trigger activation or deployment |

This task follows completed 500. Preserve its Website validation implementation and evidence, and completed 499 evidence; neither task is reopened or resized.

## Starting map and required context

- Read [AGENTS.md](../AGENTS.md), [docs map](../docs/README.md), [queue](README.md), [testing cadence](../docs/testing.md#validation-cadence-and-closeout), [task authoring](../docs/task-authoring.md) and [debugging](../docs/debugging.md).
- Trace `package.json` → `scripts/repository-tasks.ts` → `turbo.json`. Current `//#test:root` waits for package suites; `//#typecheck:tooling` waits for package typechecks; static checks are reached after the larger graph and Vite/D1.
- Inspect `tests/test-lanes.test.ts`, `vitest.root.config.ts`, `tests/mcp-instructions.test.ts`, `tsconfig.tooling.json` and current generated/build prerequisites. Do not assume every root test is cheap or independent.
- Use 331/332/337's actual discovery and preservation evidence, and current 531–535 checking programs. Record branch/base/target, installed pins and unrelated changes before work.

## Decisions and invariants

| Concern | Locked answer / owner / proof |
| --- | --- |
| Coverage | Preserve the union of current executable checks, test files/cases, meaningful assertions, static scans and explicit native/hosted owners. The graph may change node count when owners are split; prove mapped coverage rather than pinning an old count blindly. |
| Ordering | Early phase owns read-only formatting/lint, applicable architecture/config/docs checks, cheap root contracts and necessary compiler checks. These finish before expensive PostgreSQL/Worker/CLI/browser/native work where no genuine prerequisite prevents it. Retain required generated types/build artifacts and real dependency edges. |
| Single execution | Move scheduling/ownership instead of copying the same check into preflight and late acceptance. Root complete acceptance still reaches all package suites after removing artificial sequencing through test:root. Do not add a second dependency graph or scheduler. |
| Formatting | Formatter/autofix/generated-source writes finish before the measured candidate. The gate checks rather than rewrites input. A no-op format invocation does not invalidate evidence; an actual input edit does. Do not build a semantic-equivalence engine or trust a “format-only” label. |
| Failure handling | Collect independent early failures while withholding dependent/expensive work; aggregate exit stays nonzero. No retry-on-red, skipped-failure success or giant interleaved raw log dump. |
| Resources | Retain current outer concurrency one and current inner/fixture caps; keep 336's narrowly measured override separate. Optimize order before adding parallel load. |
| Adoption | Current full fresh acceptance remains `corepack pnpm check --force --summarize` until 538 explicitly qualifies reuse. Post-pass evidence/status/queue closeout uses the central metadata policy, with the executable inputs verified unchanged. |

Research: inspect installed Turbo 2.11.7, Vitest 4.1.11 and Biome pins at execution. Official [Turbo task dependencies](https://turborepo.dev/docs/crafting-your-repository/configuring-tasks) and [continue behavior](https://turborepo.dev/docs/reference/run) support declared scheduling and independent early failure collection; verify actual installed options. [Vitest selection](https://v4.vitest.dev/guide/cli) does not discover every dynamic/file-read dependency. [Biome](https://biomejs.dev/reference/cli/) separates writing fixes from read-only checks. No incidental upgrades.

**Implementation choices delegated to the agent:** exact early aggregate name and smallest split of existing compiler/root-test owners. Keep existing public check entry points usable; do not invent a generic changed-file classifier. Apply the [design review](../docs/task-authoring.md#design-review-evidence).

**No open questions at completion.** Repair routine local failures; unavailable required evidence has an exact owner/next action and is never a pass.

## Behavior and acceptance

- [x] AC1: Actual complete-gate discovery retains every required current check/assertion and excludes no runtime or trust boundary for speed.
- [x] AC2: An oversized/missing-phrase MCP instruction and an invalid tooling import/type are reported in the early phase before unrelated expensive suites; independent cheap failures can be collected in one candidate.
- [x] AC3: Required early checks/static scans execute once per complete invocation; necessary real generated/build dependencies remain ordered correctly.
- [x] AC4: Formatter writes precede validation; a no-op formatting invocation and evidence/status/queue-only closeout cannot cause an additional full gate under the documented workflow.
- [x] AC5: Empty selection, failed checks and canceled work remain distinguishable from success; current resource caps and fixture cleanup remain effective.
- [x] AC6: The completed candidate passes one fresh full gate; report time to early failure, actual stage order, check invocation counts and full-gate count without unsupported speedup claims.

| Scenario / criterion | Expected result | Proof owner |
| --- | --- | --- |
| Controlled instruction/type failures (AC2) | Useful early diagnostics; expensive fixture launch count zero | Existing lane/graph fixtures plus smallest affected real selector |
| Complete graph (AC1/AC3) | All retained owners reachable once, with necessary artifact edges | tests/test-lanes.test.ts and actual dry graph |
| Post-pass task record/queue change or no-op formatter (AC4) | Only applicable docs/queue/format checks; original code proof retained | Closeout procedure and controlled command-count fixture |
| Failure/cancellation/empty selector (AC5) | Nonzero/incomplete result, owned processes settled | Existing runner/graph fixture boundary |
| Current final candidate (AC6) | One complete fresh execution and bounded evidence | Turbo summary and original test reports |

## Implementation plan

### Milestone 1 — Reorder the existing proof graph

Inventory current commands and real read/build/generated dependencies, then move cheap failures ahead of costly fixtures. Update the existing graph assertions to prove preserved reachability and single execution, not incidental string layout. If a split is needed, preserve exact case ownership without duplicating execution.

### Milestone 2 — Prove the early-failure and closeout paths

Use controlled fixtures for invocation/order/failure sensitivity and selected real instruction/tooling checks. Run the complete candidate once after formatting, cleanup and design review. Record evidence/queue afterward and run only applicable closeout checks while executable inputs remain unchanged.

## Removal and documentation

Remove obsolete artificial scheduling edges, duplicated command ownership and conflicting “rerun everything after bookkeeping” guidance. Preserve necessary dependency edges and all meaningful negative assertions. Update [testing](../docs/testing.md), [local development](../docs/local-development.md), [task authoring](../docs/task-authoring.md) and relevant script docs with actual implemented commands; 537/538 remain planned.

## Verification

| Gate | Exact command / prerequisites | Evidence and timing |
| --- | --- | --- |
| Focused | `corepack pnpm exec vitest run --config vitest.root.config.ts tests/test-lanes.test.ts tests/mcp-instructions.test.ts` (use mapped retained selector if this task moves its owner) | Nonzero cases, ordering/coverage and both instruction failures |
| Affected compiler | `corepack pnpm typecheck:tooling` after its actual required type generation | The tooling failure is discoverable without unrelated test suites |
| Complete plan | `corepack pnpm check --dry=json` | Actual commands, prerequisites, preserved union and no duplicate owned check |
| Final deterministic | `corepack pnpm check --force --summarize` | One fresh final candidate; per-stage timing and invocation counts |
| Closeout | `corepack pnpm docs:check`; `python3 -B scripts/runner_queue.py --check`; `git diff --check`; applicable read-only formatting check | Completion metadata only; no repeat full gate |
| External acceptance | None introduced | Existing native/provider/cloud obligations and holds unchanged |

## Completion and delivery

Follow [completion and Git delivery](../docs/task-authoring.md#completion-and-git-delivery). Preserve concurrent work; record criteria and actual verification; update queue only after owned acceptance. Commit with exact subject `536-early-local-validation-and-closeout`, push to the established authorized target and verify remote containment. Use the [closeout policy](../docs/testing.md#validation-cadence-and-closeout); required failures remain incomplete. No deployment is authorized. Stop after this task unless continuation is already authorized.

## Completion record

Starting state: `main` at `938015a7`, tracking `origin/main`, clean index/worktree and no untracked files. At 11:06 the shared checkout advanced by fast-forward to `36355240` in three unrelated runner-dashboard files; the full gate and completion candidate use that base. Completed 337/535 and 499/500 evidence was preserved. Installed pins: Turbo 2.11.7, Vitest 4.1.11, Biome 2.5.14, TypeScript 5.9.3, Node 24.21.0. Installed Turbo help confirms `--continue=dependencies-successful` runs independent tasks and withholds failed dependents; the controlled run below verified that behavior. No dependency upgrade.

Implementation and design review: `turbo.json` now owns a single early aggregate for the isolated MCP instruction contract, six individually scheduled static scans and existing package/root compiler checks. Package tests, starter tests and builds depend on that aggregate; package typecheck dependency edges remain. The root Vitest config excludes the instruction file, which the new early config owns once. `check:repo` retains the local D1 smoke and complete reachability; its late static chain and the old static graph node were removed. The launcher applies dependency-successful continuation only to the complete check. Public `check:static`, focused tests and resource lanes remain callable. The structural test maps all 40 executable owners, generated prerequisites and exclusion/ownership; no production path, trust policy, resource cap, fixture owner, provider effect or duplicate scheduler changed. [Testing](../docs/testing.md) and [local development](../docs/local-development.md) describe the actual graph. 537/538 remain separate planned owners.

Verification: focused `corepack pnpm exec vitest run --config vitest.root.config.ts tests/test-lanes.test.ts` passed 9/9; `corepack pnpm test:early` passed 3/3; `corepack pnpm typecheck:tooling`, `corepack pnpm check:static`, `corepack pnpm check --dry=json` and `git diff --check` passed. Dry graph had 40 unique executable owners. One fresh `corepack pnpm check --force --summarize` passed 40/40, 0 cached, in 8m3.337s, summary `.turbo/runs/3KpMfdbPVrIi4gU1l1wiPGqLFSP.json`; root late suite passed 36 files/387 cases and early instructions passed 1 file/3 cases. Stage order in its log: static and package compilers, early instruction contract at 11:08:12, tooling compiler, early aggregate, then builds/package suites and local D1 smoke. There was one successful full-gate invocation; no speedup percentage is claimed.

Negative proof: with two exact-file backups and automatic restoration, one `corepack pnpm tasks check:early --continue=dependencies-successful` invocation injected an oversized instruction, removed the required leading phrase and added a missing tooling import. It exited 2: the instruction tests reported 4,222 > 2,048 bytes and missing phrase; TypeScript reported TS2307; lint also failed. No package test/Worker/PostgreSQL task was selected. The first instruction failure appeared in the early selector before any expensive suite; the successful full run showed the instruction check about 15 seconds after gate start, but the negative selector's precise elapsed time to first failure was not measured. Exact backups were restored and byte-compared. A post-pass `biome format --write scripts/repository-tasks.ts` applied no fixes and the file hash stayed identical. Existing lane tests preserve nonzero discovery, fixture separation and worker resource caps; the controlled failure returned nonzero with dependent work withheld.

Closeout: the validated source/config/doc diff fingerprint before completion bookkeeping was `7e822d5e49ce9275122998f7e98e0cc594c51167ff3261992c65bdaddd178835`, with new early config SHA-256 `27d28f1fcc55b2c3564ddc5ea5fcb8e7ea12001d4ba8ae40834f68578f7d7a54`. Completion evidence, queue removal and generated task view were the only later edits. Applicable docs/queue/format/diff checks passed; no further full gate was needed. Local Docker was already active and shared service was preserved; no owned process or temporary repository probe remains. External/host/cloud acceptance was not selected or claimed. Open questions: none. Delivery SHA and remote verification are reported with the final result.
