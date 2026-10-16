# Task 327 — Isolate Positive Checker Fixtures From Full-Repository Scans

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [326](326-single-execution-ax-baseline-results.md), [324](324-test-performance-baseline-and-proof-inventory.md)
**Open questions:** none

## Goal

At audit commit `e636888`, root tests run positive checks against the actual checkout, and `check:static` runs those same checkers again. Replace the redundant positive scans with small valid fixtures. Keep the actual repository scan in the authoritative static command. This removes repeated execution, not enforcement or failure detection.

## Scope

Follow [queue.json](queue.json) and named prerequisites. Apply [323's current-baseline applicability and local execution cadence](323-test-performance-without-coverage-loss-plan.md#current-baseline-applicability--mandatory-for-every-child); this task changes only local validation.

### Scope and limited implementation choices

Expected: the three positive-test bodies and their local fixture preparation. May add one small helper local to a test file or a narrowly typed fixture-root input in the existing checker if necessary. Do not change checker rules, exported result semantics, CLI success/failure mapping, test discovery, CI triggers or complete-gate scope.

The precise valid fixture layout is open, but it must be concrete and readable. Do not create dozens of meaningless files merely to preserve a historical count literal; map the counting obligation to known files and retain the actual full-repository scan separately.

### Stop condition / non-goals

Stop at duplicate positive scan elimination. No architecture relaxation, checker rewrite, blanket skip flag, new enforcement framework, coverage exclusion, cache policy or CI activation.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued
**Priority context:** P0
**Parent:** [323 — Coverage-preserving test performance](323-test-performance-without-coverage-loss-plan.md)
**Dependency context:** [324 — Baseline and inventory](324-test-performance-baseline-and-proof-inventory.md)
**Continuation:** Return to [queue.json](queue.json) after delivery; child/context pointers do not admit another task or hosted work.

### Required context and exact starting map

Read parent 323, `AGENTS.md` testing/change discipline, and current testing/configuration docs.

Expected changes:

```text
tests/architecture.test.ts
  describe: architecture and boundary enforcement
  it: passes against current repository

tests/test-conventions.test.ts
  describe: testing architecture and convention regression check
  it: passes against current repository

tests/sandbox-version.test.ts
  it: passes against current repository files
```

Inspect existing input/CLI owners:

```text
scripts/check-architecture.ts          # checkArchitecture({ rootDir })
scripts/check-test-conventions.ts      # checkTestConventions({ rootDir })
scripts/check-sandbox-version.ts       # checkSandboxVersionParity(input overrides)
package.json                          # check:static and each CLI command
tests/test-lanes.test.ts               # discovery/orchestration guard
vitest.root.config.ts                 # root test selection
```

Exact function signatures are starting observations: verify current exports before editing. No scope to change production architecture, naming, dependency boundaries, secret rules or supported image versions.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One outcome: each static checker scans the actual repository once per complete gate, while its own positive/negative behavior remains tested on controlled fixtures. Three related checker test files, at most three milestones, no checker framework or architecture-rule redesign. If a checker lacks an adequate input seam, make only the narrow seam needed to inject a fixture root; do not refactor unrelated scans.

### Engineering-quality gate

**A/B — Authority and reuse:** retain existing checker functions and CLI exit behavior. Reuse existing temporary-root fixture patterns and cleanup hooks from the same files. Do not build a second implementation of a checker in tests.

**C — State/isolation:** positive fixtures own a unique temporary directory, files, package manifests and any required directories. Clean only that root on success/failure. A selected positive test must not depend on a preceding negative test or the developer's checkout state. Do not mutate the real repository to create positive/negative evidence.

**D — Trust:** synthetic fixture content contains no real credentials. Existing secret-scanner negative examples stay synthetic and must not be copied into product files. Preserve bounded diagnostics, filenames and canonical failure categories.

**E — Guarantees:** this task primarily exercises repository-owned functions, not external provider behavior. Inspect Node filesystem/glob behavior only if a new fixture mechanism needs it; no dependency upgrade or broad research track.

**F — Constants:** expected fixture metadata is test-owned. Do not lower architecture budgets or change image/pnpm/version policy to make a tiny fixture pass. Version compatibility comes from the checker contract, not new environment variables.

**G — Rule → owner → proof:** real-checkout compliance → existing static CLI → one actual scan and nonzero exit on a real violation; checker positive interpretation → controlled fixture → exact success/details; checker negative detection → existing synthetic samples → every previous failure still detected. Public API and rendered UI contracts are not changing.

### Mandatory preservation map

| Positive test | Preserve with controlled input |
| --- | --- |
| Architecture | `ok=true`, empty errors, the expected inspected-file metadata and nonempty/current enforced-rule inventory. Preserve the purpose of the former `checkedFilesCount > 10` assertion by proving actual discovery/counting over known fixture files, not by pretending a smaller fixture scanned the repository. |
| Test conventions | `ok=true`, empty errors, an actual fixture cloud test discovered, `checkedPackages` includes root and Platform. Include the minimum valid package/config structure the checker genuinely needs. |
| Sandbox version | `ok=true`, empty errors, host/Docker Sandbox version parity, exact fixture Node image tag and root/Docker pnpm values. Preserve file-existence/bootstrap requirements at the boundary that tests them. |

Do not substitute `expect(result.ok).toBe(true)` alone for metadata assertions. Do not silently use `skipFileExistenceChecks` where the prior positive test established actual fixture-file existence. If the checker supports separate input-only validation and file checks, explicitly retain both proofs at the appropriate cost.

Keep all existing synthetic negative cases: forbidden service/dependency imports, removed source/OAuth paths, DB/provider boundary access, browser configuration/fetch/query ownership, secret/test-location conventions, missing shim digest/reaper/bootstrap/tooling, mismatched/unpinned versions and missing prefetch files. A lower number of real-checkout scans must not reduce the set of intentionally bad samples.

## Behavior and acceptance

- [ ] AC1: all three positive behaviors and metadata contracts are exercised on controlled valid inputs;
- [ ] AC2: every existing negative detection case remains discoverable and effective;
- [ ] AC3: actual repository compliance runs once per checker in the complete gate;
- [ ] AC4: fixture-root/file-existence coverage is not bypassed or made order-dependent;
- [ ] AC5: standalone CLI failure still fails the complete gate;
- [ ] AC6: selected/full tests, static commands and fresh full gate pass, with measured scan counts.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure/recovery cases

Invalid positive fixture → real checker failure, not disabled rule. Missing expected fixture file → failure at the same owning boundary. Assertion throws → temporary root removed. CLI checker reports violation → full gate remains nonzero. New rule adds a legitimate fixture prerequisite → update the small fixture explicitly rather than exempting the checker. A standalone checker is still runnable without the root test suite.

## Implementation plan

### Milestone 1 — Record coverage and prepare valid fixtures

Run all three files unchanged and the three standalone checker commands. Record their original positive assertions and negative-case inventory. Identify every filesystem input read by each positive test. Build minimal explicit valid roots/overrides, with unique paths and failure-safe cleanup; record expected discovered files and metadata before calling the checker.

**Validate before continuing:** each fixture yields the same success/result contract through the actual checker; modifying one meaningful fixture input still causes its existing expected violation. No real-checkout file is changed.

### Milestone 2 — Replace redundant positive scans

Replace only the positive default-root invocations. Keep metadata assertions using independently supplied fixture expectations. Preserve negative fixture bodies unless a shared fixture adjustment is necessary for the same contract; map each adjustment. Keep CLI checks of the actual repository in `check:static` unchanged.

**Validate before continuing:** selected positive tests, selected negative tests and each complete file pass independently. A deliberately bad fixture must still fail even if the real repository is clean.

### Milestone 3 — Verify one actual scan per gate

Trace root `check` through `check:repo` and `check:static`, including nested shell calls. Use a temporary bounded counter or equivalent trace to prove each of the three checkers receives the actual repository root once in the complete gate; small fixture invocations are separate and expected. Do not infer this solely from counting script strings. Remove temporary instrumentation after collecting evidence.

Run the existing standalone checker commands against the real checkout and preserve their failure exit semantics. Compare actual scan counts and same-scope timings with Task 324. This is not a promise that these scans dominate total runtime.

## Removal and documentation

### Documentation impact

Record the positive/negative assertion map, real-root scan count and fixture cleanup here. Update current testing prose only if it describes these tests as checking the actual repository; retain the standalone CLI as compliance authority. No architecture-rule documentation changes unless an actual rule changes, which is outside this task.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder

From repository root:

```bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/architecture.test.ts tests/test-conventions.test.ts tests/sandbox-version.test.ts
corepack pnpm check:architecture
corepack pnpm test:conventions
corepack pnpm sandbox:check
corepack pnpm docs:check
corepack pnpm check --summarize
```

Run the new positive titles and representative negatives alone with `-t`. After caching is introduced, final evidence must use the verified fresh path from parent 323. No Docker/provider/hosted suite is added merely for static checker changes.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`327-static-checker-positive-fixture-isolation`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary
