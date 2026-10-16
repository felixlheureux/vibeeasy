# Task 332 — Content-Correct Local Caching for Audited Pure Validation

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [331](331-focused-test-graph-and-complete-gate.md), [324](324-test-performance-baseline-and-proof-inventory.md)
**Open questions:** none

## Goal

At `e636888`, every Turbo task has `cache:false`, and `tests/test-lanes.test.ts` asserts that blanket policy under the title `keeps acceptance execution uncached and exposes an independent package lane`. The legitimate requirement is that effectful acceptance executes freshly—not that unchanged pure TypeScript/tests can never reuse results.

This task deliberately supersedes only the blanket all-tasks-uncached policy for the explicit audited allowlist. It does not weaken the full coverage inventory, fresh acceptance requirement, strict environment or local/provider separation.

## Scope

Follow [queue.json](queue.json) and named prerequisites. Apply [323's current-baseline applicability and local execution cadence](323-test-performance-without-coverage-loss-plan.md#current-baseline-applicability--mandatory-for-every-child); this task changes only local validation.

### Stop condition / non-goals

Stop at the audited pilot and its correctness evidence. No blanket caching, remote/shared cache, credential artifacts, hash weakening, test exclusion, new cache service, speculative build redesign or dependency upgrade. Unsafe candidates remain uncached with concrete reasons.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued — eligibility and invalidation must be proved before any task is cached.
**Priority context:** P0
**Parent:** [323](323-test-performance-without-coverage-loss-plan.md)
**Dependency context:** [324](324-test-performance-baseline-and-proof-inventory.md), [331](331-focused-test-graph-and-complete-gate.md)
**Continuation:** Return to [queue.json](queue.json) after delivery; child/context pointers do not admit another task or hosted work.

### Required context and starting map

Read parent 323, current testing/configuration/developer docs and historical Task 206's cache decision and failure evidence.

Expected owners:

```text
turbo.json
scripts/repository-tasks.ts
package.json
tests/test-lanes.test.ts
```

Inspect the allowlisted package's actual `package.json`, test config, tsconfig, dependencies, imported/read files, generated artifacts and output paths. Initial candidates may be pure `@vibeeasy/contracts` or `@vibeeasy/config` validation; these are candidates, not automatic eligibility. A package named contracts can still read files or invoke subprocesses in its tests.

Cross-cutting audit inputs include:

```text
pnpm-lock.yaml; pnpm-workspace.yaml; .node-version
shared tsconfig files; vitest.shared.ts; biome.json
packages/* source/dependency exports
root scripts/config files read by the task
retained template JSON, SQL/migration journals and fixture files where read
Wrangler/Vite/worker config and generated artifacts where consumed
```

Do not copy all these into global dependencies blindly; record the actual dependency set of each eligible task and prefer correct conservative invalidation over an unsound fast hit.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One outcome: a small explicit allowlist of pure validation tasks may reuse content-correct local results, with forced fresh validation always available. Three milestones, existing Turbo only. Do not enable every `test`, `typecheck` or `build` task at once. Start with at least one useful eligible package/task; expand only to a tightly related audited set. If generated-build outputs or root scanners require a separate substantial audit, leave those uncached and record a narrow follow-up rather than building a generic cache framework.

### Engineering-quality gate

**A/B — Authority:** Turbo owns cache keys, artifact restoration and hit/miss reporting. Use declared `inputs`, `outputs`, environment and task dependencies; no custom disk cache, timestamp heuristic or second result database. Reuse the existing strict launcher.

**C — State/failures:** identical complete inputs may hit; any relevant source, assertion, config, dependency, toolchain, environment or fixture change must miss. Failed/cancelled/partial execution cannot certify success. Required outputs must exist after a hit; a cached green log without necessary artifacts is invalid. Test isolation remains unchanged when a task actually runs.

**D — Trust/privacy:** local cache only. Explicitly prevent remote cache reads/writes through the supported pinned Turbo mechanism; do not rely on the absence of a developer's ambient token. No provider credentials, auth cookies, password-bearing logs, `.dev.vars`, environment dumps, customer source or arbitrary runtime artifacts enter cache outputs. Review cached logs as well as declared files. CI/shared cache rollout is not authorized.

**E — External facts:** verify installed Turbo cache configuration and CLI syntax against [caching](https://turborepo.dev/docs/crafting-your-repository/caching), [task configuration](https://turborepo.dev/docs/reference/configuration) and [run](https://turborepo.dev/docs/reference/run). Check the pinned binary's actual handling of local-only cache, force, dependency hashes, pass-through env, generated outputs and nested invocations. Public latest documentation alone is not proof for the repository pin.

**F — Constants/environment:** distinguish runtime toolchain identity from committed version declarations: `.node-version` and a lockfile alone do not prove the command actually used that Node/OS/architecture/runtime. Establish a supported, bounded fingerprint or fail-closed toolchain check for relevant differences. Environment affecting results must be hashed using the canonical Turbo mechanism, not only listed as pass-through. Do not add product env knobs or expose private values.

**G — Proof mapping:** eligibility → task-specific input/output table; key correctness → positive hit plus deliberate invalidation matrix; privacy → exact cached artifact/log inspection; full coverage → unchanged Task 331 graph; fresh acceptance → actual execution despite prepopulated cache, including nested shell commands.

### Locked cache allowlist and exclusions

Keep these uncached in this task:

```text
full gate/orchestration acceptance nodes
PostgreSQL integration and migration execution
Cloudflare workerd/CLI runtime acceptance
App Vite/D1 restart proof
native Docker foundation/DB/build/migration/egress
hosted/provider/cloud/browser-OAuth/LLM acceptance
destructive/setup/provisioning/cleanup commands
any task with unclassified dynamic inputs or sensitive output
```

Do not apply a global `test: { cache:true }` or broad typecheck/build rule that accidentally includes generators or runtime acceptance. Explicit package-qualified overrides are preferred for a narrow pilot. Leave conservative `cache:false` as the default.

Tracked generated-file checks require special care. For example, an Auth `ui:check` or generated Worker-type check must not hit a cache that restores an older tracked generated file and thereby hides staleness. A file should not be casually declared both a source input whose drift matters and an output overwritten by cache restoration. Keep such checks uncached until their semantics are separately proven.

Build output caching is optional here. Only include it when exact output directories/configuration and all generated prerequisites are known. Never cache `node_modules`, an entire working tree, local database state, `.wrangler` runtime directories or credentials. Document precisely why each declared output is public-safe and reproducible.

### Required per-task eligibility table

Before changing `cache:false`, record:

```text
Task/package and exact command:
Pure behavior and no external mutable dependency:
Source/test/assertion inputs:
Cross-package dependency inputs:
Non-import reads (fs/globs/subprocess/config/fixtures/artifacts):
Root config/lockfiles/toolchain/OS/architecture inputs:
Result-affecting environment and hashing owner:
Generated-file checks and stale-output risk:
Required outputs restored on a hit:
Cached stdout/stderr privacy:
Reasons excluded tasks remain uncached:
```

An unclassified row means ineligible. Do not replace the audit with a claim that a test is deterministic because it runs locally.

## Behavior and acceptance

- [ ] AC1: a useful explicit pure-task allowlist has complete input/output/environment/toolchain evidence;
- [ ] AC2: effectful/acceptance/default tasks remain uncached with a positive regression guard;
- [ ] AC3: local-only cache behavior is enforced, including ambient remote settings and log privacy;
- [ ] AC4: actual relevant perturbations miss and output restoration is byte-correct;
- [ ] AC5: failures/cancellation/stale generated inputs cannot yield false reusable success;
- [ ] AC6: forced full validation genuinely executes all required owners, including nested tasks;
- [ ] AC7: original coverage/thresholds/inventory remain and measured fresh-versus-hit results are reported separately.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure/recovery

Uncertain eligibility → leave uncached. Invalid/missing output → miss or fail, not silent success. Cache/network failure → supported local behavior or explicit error, never substitute a hosted cache. Cancellation → preserve exit/cleanup and no success receipt. Relevant env only passes through unhashed → fix ownership or reject eligibility. Numeric coverage run with a reused result → not fresh coverage evidence; force actual execution.

## Implementation plan

### Milestone 1 — Audit one useful eligible set

Inspect the actual commands and all file/env/subprocess reads for the initial candidate. Confirm Task 331's leaf graph and necessary prerequisite outputs. Choose a small explicit set, leaving other tasks uncached. Record supported local-only and force-fresh mechanisms from installed tooling. Capture a successful fresh baseline and the current numerical/behavioral coverage inventory.

**Validate before continuing:** inputs and output restoration are complete enough to explain every intended hit/miss; no credential-bearing task is eligible; no code/task graph coverage is removed.

### Milestone 2 — Implement allowlist and narrow correctness guards

Add only audited task-specific cache settings. Narrow the old blanket guard so it explicitly asserts that each excluded effectful/acceptance task remains uncached and that default policy is conservative. Add small real Turbo fixture tests or existing graph tests for the allowlist and fresh-path behavior; do not merely delete the failing blanket assertion.

Expose/document the supported fresh command, e.g. `corepack pnpm check --force --summarize` **only if verification proves force reaches every cache-enabled execution**. An explicit fresh launcher may be needed if nested Turbo calls lose the flag; keep it a small supported forwarding change, not a new scheduler. A fresh outer aggregate that silently reuses inner cached tests is not fresh acceptance.

**Validate before continuing:** actual local-only hit, relevant miss and forced execution are observed using Turbo's reports and a bounded execution sentinel. No remote network/cache contact occurs even with an ambient remote-cache configuration in a disposable controlled fixture.

### Milestone 3 — Actual invalidation/restoration matrix

Run this matrix against the eligible repository task(s) in an owned disposable checkout/cache; restore all temporary changes:

| Perturbation | Required result |
| --- | --- |
| Same complete inputs, successful prior run | Local hit; required outputs/log semantics intact |
| Test assertion or implementation source changes | Miss and actual execution |
| Relevant imported dependency source changes | Miss |
| Relevant non-import fixture/SQL/retained JSON/config read changes | Miss |
| Relevant root tsconfig/Vitest/lockfile/toolchain identity changes | Miss or explicit fail-closed incompatible-toolchain error |
| Relevant result-affecting environment changes | Miss without leaking value |
| Required generated output deleted | Restored correct output or deliberate miss; not missing-output green |
| Failed/cancelled execution | Never becomes a reusable success |
| Force-fresh invocation with warm cache | Actual task execution, not cached acceptance |
| Unrelated file change outside declared dependencies | Hit permitted only when truly irrelevant |

For output tasks, compare restored bytes to a fresh run. Test a deliberately wrong assertion/source behavior to prove a stale successful cache cannot mask it. Use a small maintained fixture for regression; the exhaustive actual-repo perturbation matrix is explicit closeout evidence, not a heavy matrix added to every ordinary test run.

## Removal and documentation

### Documentation impact

Update current testing/developer docs to distinguish cached local feedback from fresh complete acceptance, list the allowlist and invalidation ownership, and explain exact force/local-only behavior. Preserve historical Task 206 evidence as history. Do not claim every pure task has been optimized when only a pilot qualifies.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder

Record the exact installed supported flags. Starting points:

```bash
corepack pnpm check --dry=json
corepack pnpm exec vitest run --config vitest.root.config.ts tests/test-lanes.test.ts
corepack pnpm tasks typecheck --filter=@vibeeasy/contracts --summarize
corepack pnpm tasks typecheck --filter=@vibeeasy/contracts --summarize
corepack pnpm tasks typecheck --filter=@vibeeasy/contracts --force --summarize
corepack pnpm check:architecture
corepack pnpm check --force --summarize
```

The example package is conditional on eligibility; replace with the actual audited task and document the reason. Verify nested invocations explicitly. Run the unchanged full discovery inventory fresh and compare coverage where supported. No provider/remote-cache/CI activation or deployment.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`332-content-correct-local-validation-cache`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Include the eligibility table, invalidation matrix, remote-contact proof, fresh nested-execution evidence and separate fresh/hit timing samples.
