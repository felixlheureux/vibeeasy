# Task 339 — Cloud E2E Baseline and Proof Inventory

**Task contract:** 2
**Kind:** investigation
**Status:** planned
**Priority:** P0
**Depends on:** [434](434-container-browser-hosted-acceptance.md)
**Open questions:** none

## Goal

One outcome in two milestones: a reproducible complete cloud proof/ownership inventory and enough unchanged timing evidence to assess the approved helper optimizations. No general benchmark platform, reporter framework or automatic cloud rerun service. Task bodies may cover broad domains because this is an audit; defects route to scoped implementation tasks.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Deliverables and scope

Write the compact inventory/timing tables in this task's completion record or one linked evidence document under `tasks/`. Keep raw logs private outside the source tree. No tests, scripts, config, credentials, infrastructure or historical acceptance records change. Temporary diagnostic probes must be removed before committing.

Required per-case row:

```text
File + describe/it title + parameter/nested-loop variant:
Entry command and helper consumers:
Fresh identities/Projects/contexts/processes and owner registered before mutation:
Initial state (cold/warm/checkpointed/released):
Real actions, repeats and independent trust boundaries:
Assertions/intermediate states and external observation authority:
Expected cleanup order/receipts and partial-setup failure behavior:
Phase timings/counts, sample result and limitations:
```

Trace both CloudAcceptanceWorld.run/dispose and manual teardown through `release-acceptance.ts`, release/process-lifecycle fixtures and surviving dashboard/Live browser contexts. DashboardPreview was removed by 512. Record conditional provider/SQL cleanup and any browser close/reopen within a scenario; do not assume the generic world's order is universal.

Also count helper calls across all suites: `CloudOAuthFlow.create`, `completeAuthorization`, `CloudMcpClient.authorize/connect`, direct `chromium.launch`, actual surviving dashboard/Live browser-context creation, custom `CloudAcceptanceWorld` construction/disposal and overridden diagnostics. A source-visible count is not a measured network/process count.

### Stop condition and non-goals

Stop at the cloud baseline. Do not optimize helpers, share accounts/Projects, activate CI, cache/parallelize cloud tests, deploy the platform, reset shared data, add generic instrumentation or reduce scenarios.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Post-removal baseline:** [505](505-hosted-preview-removal-plan.md) retires hosted preview before this task. Use 512's explicit assertion mapping and the current retained native/Live/source model. Do not restore deleted helpers/tests to preserve historical counts; all unrelated meaningful proofs and repetitions remain required.
**Type:** Bounded inventory/measurement audit; not a harness implementation.
**Recorded admission:** First executable immediately after [434](434-container-browser-hosted-acceptance.md), by human direction on 2026-10-13. Execute 339 then 341–345; 340 is canceled. Local 324–337 follows 504 and precedes 434.
**Priority context:** P0
**Dependency context:** completed 434 under its recorded acceptance/deferral contract, current target prerequisites and the actual post-434 checkout. Reuse Task 324 environment evidence only when still applicable; neither 337, 434 nor 448 substitutes for this cloud baseline. The old guidance gate is removed; 502 owns current instructions.
**Successor:** [341](341-cloud-oauth-fixture-ownership.md).

### Required context and authoritative starting map

Read parent 338 and 323's preservation contract; `AGENTS.md`; current testing/local-development/configuration docs and actual target preflight. Inspect:

```text
package.json; scripts/cloud-test.ts; vitest.cloud.config.ts
vitest.root.config.ts; tsconfig.cloud.json
tests/cloud/config.ts; preflight.ts; preflight.test.ts
tests/cloud/fixtures.ts; fixtures.test.ts
tests/cloud/oauth.ts; oauth-ownership.test.ts; mcp.ts; actual surviving runner-browser owners
tests/cloud/providers/cloudflare.ts; providers/postgres.js import's actual TS source
all tests/cloud/**/*.cloud.test.ts and their directly imported helpers
```

[Parent 338's current-source review](338-cloud-e2e-performance-plan.md#current-source-review-and-exact-owners) records the historical 26-file audit; discover actual post-505/post-434 files and runtime cases instead of restoring deleted preview files or hardcoding a count. Use 512's explicit assertion migration/removal ledger. Ordinary helper `.test.ts` files and explicit provider-only tests are not the same as hosted `.cloud.test.ts` scenarios. No implementation change to these inputs is expected.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Engineering-quality gate

**A/B — Authority/pattern:** existing Doppler test launcher → preflight → Vitest cloud selector → world/identity/provider/browser fixtures → deployed APIs owns execution. Reuse safe failure diagnostics, owned resource IDs/receipts and phase observations already available. Read actual nested pnpm argument forwarding; do not infer that a selected path bypasses preflight.

**C — State/race/retry:** measure one world/command at a time under existing serial limits. Keep original fresh accounts, Projects, cold compute, exact reset counts and cleanup. A failed sample is an outcome, not a reason to silently retry the same mutation. Unknown provider effects remain inspect-first.

**D — Trust/target:** verify the selected test environment, explicit destructive opt-in, account/native namespace and deployed readiness before hosted side effects. Record only safe revision/phase/count data; never env dumps, auth URLs/codes, cookies, credentials, full SQL exports, provider bodies or customer source. Existing fixture names alone are not deletion authority.

**E — External facts:** verify installed Vitest discovery/title-filter/reporting APIs, Playwright Chromium revision and actual Node/pnpm/MCP/provider pins. Listing/discovery can import modules and call `cloudTestConfig()`; do not advertise it as credential-free unless proven. Use installed help/source, not guessed latest flags.

**F — Constants:** sample counts are measurement choices, not product policy. All test/hook/step bounds, retry behavior, serial settings and reset loop limits stay unchanged. Do not set a new performance quota.

**G — Rules → owners → proof:** coverage → actual scenario/loop/assertion inventory; startup/target → current preflight result; resources → world/provider receipts; comparisons → same deployed versions and same work; privacy → reviewed redacted evidence. No UI, public schema or production service change.

### Proof obligations and failure recovery

Target/readiness mismatch → stop before fixtures; no automatic deployment/reset. Signup failure → record current ownership gap for Task 341, clean only established identities/resources. Unknown create/checkpoint/release → inspect existing state; no blind command replay to get a sample. Unsettled prior world → stop later runs until receipt-owned cleanup or explicit unresolved status. No secrets in committed timing tables. Numeric coverage from local files cannot certify cloud scenario preservation.

## Behavior and acceptance

- [ ] AC1: current full file/case/variant/loop/assertion inventory and helper consumer map complete;
- [ ] AC2: harness/deployed/toolchain/target identities and sample conditions recorded without secrets;
- [ ] AC3: fresh identities, cold-state transitions, repetition counts and cleanup authority preserved;
- [ ] AC4: phase/process/fixture counts distinguished from source inference and observed timings;
- [ ] AC5: failed/blocked baseline evidence retained, with no hidden retries or fabricated full pass;
- [ ] AC6: children have exact owners and trustworthy baseline evidence or explicit measurement blockers.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

## Implementation plan

### Milestone 1 — Complete inventory and unchanged preflight

1. Capture exact Git SHA/status, installed tool/browser versions, machine/OS/architecture and selected deployment release identities. Reuse prior local inventory only if it still matches. Do not use a task title saying 'complete' as fresh proof.
2. Inspect every cloud test body and record each distinct assertion, repetition and destructive action. Discover and record the actual post-525 reset/recovery repetitions, independent Project identities, source-integrity/template variants and process-lifecycle journeys. The historical three-Project/nine-reset, two-golden-state and three-DB-replacement counts are audit leads, not instructions to restore DB-snapshot behavior; map superseded cases to 490/504/525's accepted source-only/disposable-D1 assertions and preserve every current meaningful repetition. Map native browser/image verification, retired-tool absence, removed-preview route absence and confirmed Live review, App signup/Working–Live isolation, checkpoint download, agent/dashboard creation, optional-DB and release cases. Preserve all diagnostic positive/redaction/recovery assertions added through 448. Do not restore retired Browser Run, full-size preview or first-user routes. Identify which helper each case actually uses, including direct browser processes outside the world.
3. Record current complete selector and focused path/title forwarding from `package.json` through the Doppler launcher. Separate root deterministic helper tests from hosted tests and provider-only lanes.
4. Confirm authorization/target/readiness preflight without changing configuration. If unavailable, finish source inventory and label measurements blocked; no dummy provider or altered test config substitutes for a hosted result.

**Validate before continuing:** all current `.cloud.test.ts` cases/loops mapped, target verified, baseline unchanged and no owned fixture from a prior run is still pending settlement.

### Milestone 2 — Comparable phase and operation evidence

Run the existing complete cloud command once when prerequisites and the requested fixture mutations are authorized, or reuse an existing complete same-revision run only when raw evidence identifies the same harness/deployments/work. Obtain focused baseline evidence for:

```bash
corepack pnpm test:cloud tests/cloud/golden.cloud.test.ts
corepack pnpm test:cloud tests/cloud/workspace-cold-ensure.cloud.test.ts
corepack pnpm test:cloud tests/cloud/workspace-readiness.cloud.test.ts
```

Audit release guards before sampling: `source-integrity.cloud.test.ts` currently compares the serving Platform release to the checkout HEAD. Do not disable that guard, forge revision metadata, or auto-deploy to make an old/new harness comparison run. Reuse valid matching evidence or record the need for a separately authorized matching rollout and the blocked baseline. If deployments differ, report the confounder instead of attributing the difference solely to harness optimization.

Run sequentially. Do not run all three again simply because a complete run already provided equivalent per-case samples. Use up to a few comparable targeted repetitions only when needed for a timing claim and within authorized provider cost/resource limits. Do not reduce internal test loops to make benchmarking cheap.

Separate browser launch/context time from real signup/consent/token exchange; DB fixture lifecycle from SQL latency; fixture/compute startup from scenario actions; readiness from no-reload HMR; checkpoint/release/reset/recovery from diagnostics/cleanup. Use a monotonic local clock and bounded safe phase identifiers if temporary instrumentation is needed. Diagnostic count probes and instrumented timings must be distinguished from unmodified execution samples.

Record failed attempts, primary failure phase, all cleanup outcomes, actual sample count and release/placement changes. No averages that discard timeouts; no provider variability claim from a single pass. If an existing product failure blocks a complete run, retain its identity and make the missing full baseline explicit.

## Removal and documentation

Update the authoritative docs and task evidence for this outcome in the same change. Remove only owned obsolete helpers/instructions/debug residues; preserve all unrelated behavior, historical failure evidence and explicit holds. A no-code investigation updates its evidence and resulting recommendation only.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder

Verify installed argument semantics first. Existing commands from repository root:

```bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/cloud/config.test.ts tests/cloud/preflight.test.ts tests/cloud/oauth-ownership.test.ts tests/cloud/fixtures.test.ts
corepack pnpm check:architecture
corepack pnpm docs:check
# Explicit hosted preflight/execution; requires approved test config and resources:
corepack pnpm cloud:preflight
corepack pnpm test:cloud
```

Read the actual scripts if names have changed. This is measurement/docs work: an unchanged full deterministic gate from the same baseline may be referenced with its exact SHA, not claimed rerun. Any maintained code instrumentation would require its own tests and the fresh full deterministic gate, and is outside the preferred audit diff.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`339-cloud-e2e-baseline-and-proof-inventory`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary
